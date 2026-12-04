/// <reference types="@webgpu/types" />
import Node from "./Node";
import Camera from "./Camera";
import WebGPUMesh from "./WebGPUMesh";
import WebGPUProgram from "./WebGPUProgram";
/** Pairs a WebGPU mesh and program, exactly as DrawSet does for WebGL. */
export default class WebGPUDrawSet extends Node {
    readonly mesh: WebGPUMesh;
    readonly program: WebGPUProgram;
    private uniform?;
    private bindGroup?;
    private mvp;
    private data;
    private deleted;
    constructor(mesh: WebGPUMesh, program: WebGPUProgram);
    encode(pass: GPURenderPassEncoder, camera?: Camera): void;
    encodePass(encoder: GPUCommandEncoder, target: GPURenderPassColorAttachment, timestampWrites?: GPURenderPassTimestampWrites): void;
    /** Mesh/program can be shared; delete them separately when no longer used. */
    delete(): void;
}
