/// <reference types="@webgpu/types" />
export default class WebGPUBindings {
    readonly device: GPUDevice;
    readonly label: string;
    readonly layout: GPUBindGroupLayout;
    private group;
    constructor(device: GPUDevice, entries: GPUBindGroupLayoutEntry[], resources: GPUBindGroupEntry[], label?: string);
    private createGroup;
    update(resources: GPUBindGroupEntry[]): void;
    bind(pass: GPUComputePassEncoder | GPURenderPassEncoder, index?: number): void;
}
