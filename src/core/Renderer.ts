import { vec2 } from "gl-matrix";
import Camera from "./Camera";
import Node from "./Node";
import { Viewport } from "./Types";
import RenderGeometry from "./RenderGeometry";
import RenderMaterial from "./RenderMaterial";
import DrawSet from "./DrawSet";
import WebGPUDrawSet from "./WebGPUDrawSet";
import WebGLRenderer from "./WebGLRenderer";
import WebGPURenderer from "./WebGPURenderer";

export interface RendererOptions {
  backend: "webgl" | "webgpu";
  dpi?: number;
}

/** The common cube-rendering subset of Bolt's renderer API. */
export interface Renderer {
  readonly backend: "webgl" | "webgpu";
  dpi: number;
  autoSort: boolean;
  readonly camera: Camera;
  readonly viewport: Viewport;
  setCamera(camera: Camera): void;
  clear(r: number, g: number, b: number, a: number): void;
  setViewPort(x: number, y: number, width: number, height: number): void;
  resizeCanvasToDisplay(): void;
  resizeCanvasToSize(size: vec2): void;
  draw(scene: Node, onBeforeDraw?: () => void, onAfterDraw?: () => void): void;
  onAfterDraw(callback: () => void): void;
  forceDepthSort(): void;
  createDrawSet(
    geometry: RenderGeometry,
    material?: RenderMaterial
  ): DrawSet | WebGPUDrawSet;
  dispose(): void;
}

export async function createRenderer(
  canvas: HTMLCanvasElement,
  options: RendererOptions
): Promise<Renderer> {
  if (options.backend !== "webgpu" && options.backend !== "webgl")
    throw new Error("Choose webgpu or webgl.");
  const renderer =
    options.backend === "webgpu" ? new WebGPURenderer() : new WebGLRenderer();
  try {
    await renderer.init(canvas, { dpi: options.dpi });
    return renderer;
  } catch (error) {
    renderer.dispose();
    throw error;
  }
}
