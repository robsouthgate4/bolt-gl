/// <reference types="@webgpu/types" />
import WebGPUMesh from "./WebGPUMesh";
import WebGPUResources, { WebGPUResourceMap } from "./WebGPUResources";
import WebGPUTexture from "./WebGPUTexture";
/** WGSL counterpart of Program. Pipeline variants encode per-draw render state. */
export default class WebGPUProgram {
    readonly device: GPUDevice;
    readonly format: GPUTextureFormat;
    transparent: boolean;
    cullFace: number;
    color: [number, number, number];
    opacity: number;
    readonly bindGroupLayout: GPUBindGroupLayout;
    private module;
    private layout;
    private pipelines;
    readonly resources?: WebGPUResources;
    static create(device: GPUDevice, format: GPUTextureFormat, code: string, resources?: WebGPUResourceMap, label?: string): Promise<WebGPUProgram>;
    constructor(device: GPUDevice, format: GPUTextureFormat, code?: string, resources?: WebGPUResourceMap);
    use(pass: GPURenderPassEncoder, mesh: WebGPUMesh): void;
    setUniform(name: string, value: number | ArrayLike<number>): this;
    setTexture(name: string, texture: WebGPUTexture): this;
    getUniforms(name: string): import("./WebGPUUniforms").default;
    delete(): void;
}
