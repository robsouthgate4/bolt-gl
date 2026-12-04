/// <reference types="@webgpu/types" />
import WebGPUBindings from "./WebGPUBindings";
export default class WebGPUFullscreenPass {
    readonly pipeline: GPURenderPipeline;
    readonly bindings: WebGPUBindings[];
    readonly label: string;
    private constructor();
    static create(device: GPUDevice, code: string, format: GPUTextureFormat, bindings?: WebGPUBindings[], label?: string): Promise<WebGPUFullscreenPass>;
    encode(encoder: GPUCommandEncoder, target: GPURenderPassColorAttachment, timestampWrites?: GPURenderPassTimestampWrites): void;
}
