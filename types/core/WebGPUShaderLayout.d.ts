import { WebGPUUniformSchema } from "./WebGPUUniforms";
export default class WebGPUShaderLayout {
    readonly bindings: Map<string, {
        binding: number;
        uniform?: string | undefined;
    }>;
    private code;
    constructor(code: string);
    uniformSchema(name: string): WebGPUUniformSchema;
}
