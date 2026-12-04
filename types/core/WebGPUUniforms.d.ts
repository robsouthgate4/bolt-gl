/// <reference types="@webgpu/types" />
import WebGPUBuffer from "./WebGPUBuffer";
export declare type UniformType = "f32" | "i32" | "u32" | "vec2f" | "vec3f" | "vec4f" | "mat4x4f";
export declare type WebGPUUniformSchema = Record<string, UniformType | {
    type: UniformType;
    count: number;
}>;
export default class WebGPUUniforms extends WebGPUBuffer {
    private fields;
    private data;
    private dirty;
    constructor(device: GPUDevice, schema: WebGPUUniformSchema, label?: string);
    setUniform(name: string, value: number | ArrayLike<number>): this;
    get names(): string[];
    flush(): void;
}
