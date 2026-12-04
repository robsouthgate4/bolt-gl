/// <reference types="@webgpu/types" />
import RenderGeometry from "./RenderGeometry";
/** WebGPU counterpart of Mesh: owns vertex/index buffers and depth settings. */
export default class WebGPUMesh {
    readonly device: GPUDevice;
    readonly positions?: GPUBuffer;
    readonly normals?: GPUBuffer;
    readonly indices?: GPUBuffer;
    readonly procedural: boolean;
    readonly count: number;
    depthTest: boolean;
    depthWrite: boolean;
    deleted: boolean;
    instanceCount: number;
    static fullscreen(device: GPUDevice): WebGPUMesh;
    constructor(device: GPUDevice, geometry?: RenderGeometry);
    draw(pass: GPURenderPassEncoder): void;
    delete(): void;
}
