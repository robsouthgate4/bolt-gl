import { mat4 } from "gl-matrix";
import Node from "./Node";
import Camera from "./Camera";
import WebGPUMesh from "./WebGPUMesh";
import WebGPUProgram from "./WebGPUProgram";

/** Pairs a WebGPU mesh and program, exactly as DrawSet does for WebGL. */
export default class WebGPUDrawSet extends Node {
  private uniform?: GPUBuffer;
  private bindGroup?: GPUBindGroup;
  private mvp = mat4.create();
  private data = new Float32Array(20);
  private deleted = false;

  constructor(readonly mesh: WebGPUMesh, readonly program: WebGPUProgram) {
    super();
    if (mesh.device !== program.device)
      throw new Error("Mesh and program must use the same device.");
    if (program.resources) return;
    this.uniform = mesh.device.createBuffer({
      size: 80,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.bindGroup = mesh.device.createBindGroup({
      layout: program.bindGroupLayout,
      entries: [{ binding: 0, resource: { buffer: this.uniform } }],
    });
  }

  encode(pass: GPURenderPassEncoder, camera?: Camera) {
    if (this.deleted) throw new Error("Draw set has been deleted.");
    if (!this.program.resources && !camera) throw new Error("The default program requires a camera.");
    this.program.use(pass, this.mesh);
    if (this.program.resources) { this.mesh.draw(pass); return; }
    mat4.multiply(this.mvp, camera!.projectionView, this.modelMatrix);
    this.data.set(this.mvp);
    this.data.set(this.program.color, 16);
    this.data[19] = this.program.opacity;
    this.mesh.device.queue.writeBuffer(this.uniform!, 0, this.data.buffer);
    pass.setBindGroup(0, this.bindGroup!);
    this.mesh.draw(pass);
  }

  encodePass(encoder: GPUCommandEncoder, target: GPURenderPassColorAttachment, timestampWrites?: GPURenderPassTimestampWrites) {
    if (!this.mesh.procedural || !this.program.resources) throw new Error("encodePass requires a fullscreen mesh and resource-backed program.");
    const pass = encoder.beginRenderPass({ colorAttachments: [target], timestampWrites });
    try { this.encode(pass); } finally { pass.end(); }
  }

  /** Mesh/program can be shared; delete them separately when no longer used. */
  delete() {
    if (this.deleted) return;
    this.uniform?.destroy();
    this.deleted = true;
  }
}
