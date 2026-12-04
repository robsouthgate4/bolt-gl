/// <reference types="@webgpu/types" />
import WebGPUBindings from "./WebGPUBindings";
import { WebGPUResourceMap } from "./WebGPUResources";
import WebGPUTexture from "./WebGPUTexture";
export default class WebGPUComputeProgram {
    readonly device: GPUDevice;
    readonly pipeline: GPUComputePipeline;
    readonly bindings: WebGPUBindings[];
    readonly label: string;
    private resources?;
    private constructor();
    static create(device: GPUDevice, code: string, bindings?: WebGPUBindings[] | WebGPUResourceMap, entryPoint?: string, label?: string): Promise<WebGPUComputeProgram>;
    encode(encoder: GPUCommandEncoder, workgroups: [number, number, number], timestampWrites?: GPUComputePassTimestampWrites): void;
    setUniform(name: string, value: number | ArrayLike<number>): this;
    setTexture(name: string, texture: WebGPUTexture): this;
    getUniforms(name: string): import("./WebGPUUniforms").default;
    delete(): void;
}
