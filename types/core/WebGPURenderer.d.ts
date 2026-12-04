/// <reference types="@webgpu/types" />
import { vec2 } from "gl-matrix";
import Camera from "./Camera";
import Node from "./Node";
import { Viewport } from "./Types";
import type { Renderer } from "./Renderer";
import RenderGeometry from "./RenderGeometry";
import RenderMaterial from "./RenderMaterial";
import WebGPUDrawSet from "./WebGPUDrawSet";
export interface WebGPUParams {
    dpi?: number;
    powerPreference?: GPUPowerPreference;
    alpha?: boolean;
    timestampQueries?: boolean;
}
/** Bolt's renderer flow implemented using WebGPU command encoders and pipelines. */
export default class WebGPURenderer implements Renderer {
    private static instance;
    static getInstance(): WebGPURenderer;
    readonly backend: "webgpu";
    private canvas;
    private device;
    private context;
    private format;
    private depth?;
    private _camera;
    private _viewport;
    private ready;
    private initializing;
    private lostMessage;
    private opaqueNodes;
    private transparentNodes;
    private afterDrawCallbacks;
    private ownedDraws;
    private sortPosition;
    dpi: number;
    autoSort: boolean;
    init(canvas: HTMLCanvasElement, { dpi, powerPreference, alpha, timestampQueries }?: WebGPUParams): Promise<void>;
    private assertActive;
    getContext(): GPUCanvasContext;
    getDevice(): GPUDevice;
    createEncoder(label?: string): GPUCommandEncoder;
    submit(encoder: GPUCommandEncoder): void;
    colorAttachment(clearValue?: GPUColor): GPURenderPassColorAttachment;
    get presentationFormat(): GPUTextureFormat;
    setCamera(camera: Camera): void;
    get camera(): Camera;
    get activeCamera(): Camera;
    get viewport(): Viewport;
    setViewPort(x: number, y: number, width: number, height: number): void;
    resizeCanvasToDisplay(): void;
    resizeCanvasToSize(size: vec2): void;
    private beginPass;
    /** Like Bolt.clear, submits a clear immediately; draw does not implicitly clear. */
    clear(r: number, g: number, b: number, a: number): void;
    private sortByDepth;
    forceDepthSort(): void;
    onAfterDraw(callback: () => void): void;
    draw(drawables: Node, onBeforeDraw?: () => void, onAfterDraw?: () => void): void;
    createDrawSet(geometry: RenderGeometry, material?: RenderMaterial): WebGPUDrawSet;
    dispose(): void;
}
