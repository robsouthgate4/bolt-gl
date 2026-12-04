import { vec2 } from "gl-matrix";
import Bolt from "./Bolt";
import Camera from "./Camera";
import Node from "./Node";
import Mesh from "./Mesh";
import Program from "./Program";
import DrawSet from "./DrawSet";
import WebGPUDrawSet from "./WebGPUDrawSet";
import { BoltParams } from "./Types";
import type { Renderer } from "./Renderer";
import RenderGeometry from "./RenderGeometry";
import RenderMaterial from "./RenderMaterial";
import { normalVertexGLSL, normalFragmentGLSL } from "./RendererShaders";

/** Thin adapter: all WebGL drawing and state management remains in Bolt. */
export default class WebGLRenderer implements Renderer {
  readonly backend = "webgl" as const;
  readonly bolt = Bolt.getInstance();
  private ready = false;
  private ownedDraws = new Set<DrawSet>();
  private static active?: WebGLRenderer;

  init(canvas: HTMLCanvasElement, params: BoltParams = {}) {
    if (this.ready || WebGLRenderer.active)
      throw new Error(
        "Bolt uses one WebGL singleton. Dispose the active wrapper before initializing another."
      );
    if (
      !canvas.getContext("webgl2", {
        antialias: false,
        alpha: true,
        premultipliedAlpha: true,
        stencil: false,
        preserveDrawingBuffer: false,
        ...params,
      })
    )
      throw new Error(
        "Cannot create WebGL2 context. Use a fresh canvas when switching backends."
      );
    this.bolt.init(canvas, params);
    this.ready = true;
    WebGLRenderer.active = this;
    this.setViewPort(0, 0, canvas.width, canvas.height);
  }

  private assertActive() {
    if (!this.ready || this.bolt.gl.isContextLost())
      throw new Error(
        "Initialize the renderer before use, or recreate it after context loss."
      );
  }
  getContext() {
    this.assertActive();
    return this.bolt.getContext();
  }
  get camera() {
    return this.bolt.camera;
  }
  get activeCamera() {
    return this.bolt.activeCamera;
  }
  get viewport() {
    return this.bolt.viewport;
  }
  get dpi() {
    return this.bolt.dpi;
  }
  set dpi(value: number) {
    this.bolt.dpi = value;
  }
  get autoSort() {
    return this.bolt.autoSort;
  }
  set autoSort(value: boolean) {
    this.bolt.autoSort = value;
  }
  setCamera(camera: Camera) {
    this.bolt.setCamera(camera);
  }
  clear(r: number, g: number, b: number, a: number) {
    this.assertActive();
    this.bolt.clear(r, g, b, a);
  }
  setViewPort(x: number, y: number, width: number, height: number) {
    this.assertActive();
    this.bolt.setViewPort(x, y, width, height);
  }
  resizeCanvasToDisplay() {
    this.assertActive();
    this.bolt.resizeCanvasToDisplay();
  }
  resizeCanvasToSize(size: vec2) {
    this.assertActive();
    this.bolt.resizeCanvasToSize(size);
  }
  forceDepthSort() {
    this.bolt.forceDepthSort();
  }
  onAfterDraw(callback: () => void) {
    this.bolt.onAfterDraw(callback);
  }

  draw(scene: Node, onBeforeDraw?: () => void, onAfterDraw?: () => void) {
    this.assertActive();
    if (!this.camera) throw new Error("Call setCamera before draw.");
    scene.traverse((node) => {
      if (node instanceof WebGPUDrawSet)
        throw new Error("WebGLRenderer requires a WebGL DrawSet.");
    });
    this.bolt.draw(scene, onBeforeDraw, onAfterDraw);
  }

  createDrawSet(geometry: RenderGeometry, material = new RenderMaterial()) {
    this.assertActive();
    if (geometry.indices.some((index) => index > 65535))
      throw new Error("Bolt Mesh currently supports only 16-bit indices.");
    const mesh = new Mesh({
      positions: geometry.positions,
      normals: geometry.normals,
      indices: new Uint16Array(geometry.indices),
    });
    const program = new Program(normalVertexGLSL, normalFragmentGLSL);
    program.setVector3("color", material.color);
    const draw = new DrawSet(mesh, program);
    this.ownedDraws.add(draw);
    return draw;
  }

  dispose() {
    for (const draw of this.ownedDraws) {
      draw.mesh.delete();
      draw.program.delete();
    }
    this.ownedDraws.clear();
    this.ready = false;
    if (WebGLRenderer.active === this) WebGLRenderer.active = undefined;
  }
}
