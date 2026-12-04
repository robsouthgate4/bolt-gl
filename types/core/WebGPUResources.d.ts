/// <reference types="@webgpu/types" />
import WebGPUBindings from "./WebGPUBindings";
import WebGPUTexture from "./WebGPUTexture";
import WebGPUUniforms from "./WebGPUUniforms";
declare type TextureResource = {
    texture: WebGPUTexture;
    dimension?: GPUTextureViewDimension;
    sampleType?: GPUTextureSampleType;
    storage?: GPUTextureFormat;
};
declare type SamplerResource = {
    sampler: GPUSampler;
    type?: GPUSamplerBindingType;
};
export declare type WebGPUResourceMap = Record<string, WebGPUUniforms | TextureResource | SamplerResource>;
export default class WebGPUResources {
    readonly device: GPUDevice;
    readonly bindings: WebGPUBindings;
    private entries;
    private dirty;
    private owned;
    private indices;
    private uniformBlocks;
    constructor(device: GPUDevice, resources: WebGPUResourceMap, visibility: GPUShaderStageFlags, label: string, code?: string);
    private resources;
    setUniform(name: string, value: number | ArrayLike<number>): this;
    getUniforms(name: string): WebGPUUniforms;
    dispose(): void;
    setTexture(name: string, texture: WebGPUTexture): this;
    flush(): void;
}
export {};
