/// <reference types="@webgpu/types" />
export default class WebGPUBuffer {
    readonly device: GPUDevice;
    readonly buffer: GPUBuffer;
    readonly size: number;
    private disposed;
    constructor(device: GPUDevice, descriptor: GPUBufferDescriptor);
    write(data: ArrayBufferView, offset?: number): void;
    binding(offset?: number, size?: number): GPUBufferBinding;
    dispose(): void;
}
