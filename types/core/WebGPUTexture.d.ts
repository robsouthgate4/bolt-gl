/// <reference types="@webgpu/types" />
export default class WebGPUTexture {
    readonly device: GPUDevice;
    readonly texture: GPUTexture;
    readonly view: GPUTextureView;
    private disposed;
    constructor(device: GPUDevice, descriptor: GPUTextureDescriptor);
    attachment(clearValue?: GPUColor): GPURenderPassColorAttachment;
    dispose(): void;
}
