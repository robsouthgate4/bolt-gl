/// <reference types="@webgpu/types" />
import { vec2, vec3 } from "gl-matrix";
import Camera from "./Camera";
import Node from "./Node";
import { Viewport } from "./Types";
import type { Renderer } from "./Renderer";
import { drawingBufferSize } from "./RendererUtils";
import RenderGeometry from "./RenderGeometry";
import RenderMaterial from "./RenderMaterial";
import WebGPUMesh from "./WebGPUMesh";
import WebGPUProgram from "./WebGPUProgram";
import WebGPUDrawSet from "./WebGPUDrawSet";
import DrawSet from "./DrawSet";

export interface WebGPUParams {
  dpi?: number;
  powerPreference?: GPUPowerPreference;
  alpha?: boolean;
  timestampQueries?: boolean;
}

/** Bolt's renderer flow implemented using WebGPU command encoders and pipelines. */
export default class WebGPURenderer implements Renderer {
  private static instance: WebGPURenderer;
  static getInstance() {
    if (!this.instance) this.instance = new WebGPURenderer();
    return this.instance;
  }

  readonly backend = "webgpu" as const;
  private canvas!: HTMLCanvasElement;
  private device!: GPUDevice;
  private context!: GPUCanvasContext;
  private format!: GPUTextureFormat;
  private depth?: GPUTexture;
  private _camera!: Camera;
  private _viewport!: Viewport;
  private ready = false;
  private initializing = false;
  private lostMessage = "";
  private opaqueNodes: WebGPUDrawSet[] = [];
  private transparentNodes: WebGPUDrawSet[] = [];
  private afterDrawCallbacks: (() => void)[] = [];
  private ownedDraws = new Set<WebGPUDrawSet>();
  private sortPosition = vec3.create();
  dpi = 1;
  autoSort = true;

  async init(
    canvas: HTMLCanvasElement,
    { dpi = 1, powerPreference, alpha = false, timestampQueries = false }: WebGPUParams = {}
  ) {
    if (this.ready || this.initializing)
      throw new Error("Renderer already initialized or initializing.");
    if (typeof navigator === "undefined" || !navigator.gpu)
      throw new Error(
        "WebGPU unavailable. Use HTTPS or localhost in a supported browser, or choose WebGL."
      );
    drawingBufferSize(1, 1, dpi);
    this.initializing = true;
    let device: GPUDevice | undefined;
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference });
      if (!adapter) throw new Error("No WebGPU adapter available.");
      device = await adapter.requestDevice({
        requiredFeatures: timestampQueries && adapter.features.has("timestamp-query") ? ["timestamp-query"] : [],
      });
      const context = canvas.getContext("webgpu");
      if (!context)
        throw new Error(
          "Cannot create WebGPU context. Use a fresh canvas when switching backends."
        );
      this.canvas = canvas;
      this.device = device;
      this.context = context;
      this.format = navigator.gpu.getPreferredCanvasFormat();
      this.dpi = dpi;
      this.lostMessage = "";
      context.configure({
        device,
        format: this.format,
        alphaMode: alpha ? "premultiplied" : "opaque",
      });
      this.ready = true;
      const currentDevice = device;
      device.lost.then((info) => {
        if (this.ready && this.device === currentDevice)
          this.lostMessage =
            info.message || "WebGPU device lost. Recreate the renderer.";
      });
      this.resizeCanvasToDisplay();
      this.setViewPort(0, 0, canvas.width, canvas.height);
    } catch (error) {
      this.ready = false;
      this.depth?.destroy();
      this.depth = undefined;
      this.context?.unconfigure();
      device?.destroy();
      throw error;
    } finally {
      this.initializing = false;
    }
  }

  private assertActive() {
    if (!this.ready || this.lostMessage)
      throw new Error(
        this.lostMessage || "Initialize the renderer before use."
      );
  }

  getContext() {
    this.assertActive();
    return this.context;
  }
  getDevice() {
    this.assertActive();
    return this.device;
  }
  createEncoder(label = "Bolt frame") {
    this.assertActive();
    return this.device.createCommandEncoder({ label });
  }
  submit(encoder: GPUCommandEncoder) {
    this.assertActive();
    this.device.queue.submit([encoder.finish()]);
  }
  colorAttachment(clearValue: GPUColor = [0, 0, 0, 1]): GPURenderPassColorAttachment {
    this.assertActive();
    return { view: this.context.getCurrentTexture().createView(), clearValue, loadOp: "clear", storeOp: "store" };
  }
  get presentationFormat() {
    this.assertActive();
    return this.format;
  }
  setCamera(camera: Camera) {
    this._camera = camera;
  }
  get camera() {
    return this._camera;
  }
  get activeCamera() {
    return this._camera;
  }
  get viewport() {
    return this._viewport;
  }

  setViewPort(x: number, y: number, width: number, height: number) {
    this.assertActive();
    if (
      ![x, y, width, height].every(Number.isFinite) ||
      x < 0 ||
      y < 0 ||
      width < 0 ||
      height < 0 ||
      x + width > this.canvas.width ||
      y + height > this.canvas.height
    )
      throw new Error("Viewport must fit within the drawing buffer.");
    this._viewport = { offsetX: x, offsetY: y, width, height };
  }

  resizeCanvasToDisplay() {
    this.assertActive();
    this.resizeCanvasToSize([
      this.canvas.clientWidth,
      this.canvas.clientHeight,
    ]);
  }

  resizeCanvasToSize(size: vec2) {
    this.assertActive();
    const [width, height] = drawingBufferSize(
      size[0],
      size[1],
      this.dpi,
      this.device.limits.maxTextureDimension2D
    );
    if (
      this.depth &&
      this.canvas.width === width &&
      this.canvas.height === height
    )
      return;
    this.canvas.width = width;
    this.canvas.height = height;
    this.depth?.destroy();
    this.depth = this.device.createTexture({
      size: [width, height],
      format: "depth24plus",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
  }

  private beginPass(encoder: GPUCommandEncoder, color?: GPUColor) {
    return encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.context.getCurrentTexture().createView(),
          clearValue: color,
          loadOp: color ? "clear" : "load",
          storeOp: "store",
        },
      ],
      depthStencilAttachment: {
        view: this.depth!.createView(),
        depthClearValue: 1,
        depthLoadOp: color ? "clear" : "load",
        depthStoreOp: "store",
      },
    });
  }

  /** Like Bolt.clear, submits a clear immediately; draw does not implicitly clear. */
  clear(r: number, g: number, b: number, a: number) {
    this.assertActive();
    const encoder = this.device.createCommandEncoder();
    this.beginPass(encoder, { r, g, b, a }).end();
    this.device.queue.submit([encoder.finish()]);
  }

  private sortByDepth(nodes: WebGPUDrawSet[]) {
    for (const node of nodes) {
      vec3.set(
        this.sortPosition,
        node.modelMatrix[12],
        node.modelMatrix[13],
        node.modelMatrix[14]
      );
      vec3.transformMat4(
        this.sortPosition,
        this.sortPosition,
        this._camera.projectionView
      );
      node.cameraDepth = this.sortPosition[2];
    }
    nodes.sort((a, b) => b.cameraDepth - a.cameraDepth);
  }

  forceDepthSort() {
    this.sortByDepth(this.opaqueNodes);
    this.sortByDepth(this.transparentNodes);
  }
  onAfterDraw(callback: () => void) {
    this.afterDrawCallbacks.push(callback);
  }

  draw(drawables: Node, onBeforeDraw?: () => void, onAfterDraw?: () => void) {
    this.assertActive();
    if (!this._camera) throw new Error("Call setCamera before draw.");
    onBeforeDraw?.();
    this._camera.update();
    this.opaqueNodes = [];
    this.transparentNodes = [];
    if (!drawables.draw) return;
    drawables.updateModelMatrix();
    const visit = (node: Node) => {
      if (!node.draw) return;
      if (node instanceof DrawSet)
        throw new Error(
          "WebGPURenderer requires WebGPUDrawSet, not a WebGL DrawSet."
        );
      if (node instanceof WebGPUDrawSet) {
        if (
          node.mesh.device !== this.device ||
          node.program.format !== this.format
        )
          throw new Error(
            "Draw set belongs to a different renderer device or format."
          );
        (node.program.transparent
          ? this.transparentNodes
          : this.opaqueNodes
        ).push(node);
      }
      node.children.forEach(visit);
    };
    visit(drawables);
    if (this.autoSort) this.forceDepthSort();
    const encoder = this.device.createCommandEncoder();
    const pass = this.beginPass(encoder);
    const { offsetX, offsetY, width, height } = this._viewport;
    // Bolt viewport coordinates originate at bottom-left; WebGPU uses top-left.
    pass.setViewport(
      offsetX,
      this.canvas.height - offsetY - height,
      width,
      height,
      0,
      1
    );
    for (const node of [...this.opaqueNodes, ...this.transparentNodes])
      node.encode(pass, this._camera);
    pass.end();
    this.device.queue.submit([encoder.finish()]);
    onAfterDraw?.();
    const callbacks = this.afterDrawCallbacks.splice(0);
    callbacks.forEach((callback) => callback());
  }

  createDrawSet(geometry: RenderGeometry, material = new RenderMaterial()) {
    this.assertActive();
    const mesh = new WebGPUMesh(this.device, geometry);
    const program = new WebGPUProgram(this.device, this.format);
    program.color = material.color;
    const draw = new WebGPUDrawSet(mesh, program);
    this.ownedDraws.add(draw);
    return draw;
  }

  dispose() {
    for (const draw of this.ownedDraws) {
      draw.delete();
      draw.mesh.delete();
      draw.program.delete();
    }
    this.ownedDraws.clear();
    this.opaqueNodes = [];
    this.transparentNodes = [];
    this.afterDrawCallbacks = [];
    this.depth?.destroy();
    this.depth = undefined;
    this.context?.unconfigure();
    this.ready = false;
    this.device?.destroy();
  }
}
