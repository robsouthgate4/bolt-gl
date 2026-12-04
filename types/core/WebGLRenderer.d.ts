import { vec2 } from "gl-matrix";
import Bolt from "./Bolt";
import Camera from "./Camera";
import Node from "./Node";
import DrawSet from "./DrawSet";
import { BoltParams } from "./Types";
import type { Renderer } from "./Renderer";
import RenderGeometry from "./RenderGeometry";
import RenderMaterial from "./RenderMaterial";
/** Thin adapter: all WebGL drawing and state management remains in Bolt. */
export default class WebGLRenderer implements Renderer {
    readonly backend: "webgl";
    readonly bolt: Bolt;
    private ready;
    private ownedDraws;
    private static active?;
    init(canvas: HTMLCanvasElement, params?: BoltParams): void;
    private assertActive;
    getContext(): WebGL2RenderingContext;
    get camera(): Camera;
    get activeCamera(): Camera;
    get viewport(): import("./Types").Viewport;
    get dpi(): number;
    set dpi(value: number);
    get autoSort(): boolean;
    set autoSort(value: boolean);
    setCamera(camera: Camera): void;
    clear(r: number, g: number, b: number, a: number): void;
    setViewPort(x: number, y: number, width: number, height: number): void;
    resizeCanvasToDisplay(): void;
    resizeCanvasToSize(size: vec2): void;
    forceDepthSort(): void;
    onAfterDraw(callback: () => void): void;
    draw(scene: Node, onBeforeDraw?: () => void, onAfterDraw?: () => void): void;
    createDrawSet(geometry: RenderGeometry, material?: RenderMaterial): DrawSet;
    dispose(): void;
}
