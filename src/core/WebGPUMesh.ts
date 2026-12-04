/// <reference types="@webgpu/types" />
import RenderGeometry from "./RenderGeometry";

/** WebGPU counterpart of Mesh: owns vertex/index buffers and depth settings. */
export default class WebGPUMesh {
  readonly positions?: GPUBuffer;
  readonly normals?: GPUBuffer;
  readonly indices?: GPUBuffer;
  readonly procedural: boolean;
  readonly count: number;
  depthTest = true;
  depthWrite = true;
  deleted = false;
  instanceCount = 1;

  static fullscreen(device: GPUDevice) { return new WebGPUMesh(device); }

  constructor(readonly device: GPUDevice, geometry?: RenderGeometry) {
    this.procedural = !geometry;
    if (!geometry) {
      this.count = 3;
      this.depthTest = false;
      this.depthWrite = false;
      return;
    }
    const upload = (data: Float32Array | Uint32Array, usage: number) => {
      const buffer = device.createBuffer({
        size: data.byteLength,
        usage,
        mappedAtCreation: true,
      });
      new Uint8Array(buffer.getMappedRange()).set(
        new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      );
      buffer.unmap();
      return buffer;
    };
    this.positions = upload(geometry.positions, GPUBufferUsage.VERTEX);
    this.normals = upload(geometry.normals, GPUBufferUsage.VERTEX);
    this.indices = upload(geometry.indices, GPUBufferUsage.INDEX);
    this.count = geometry.indices.length;
  }

  draw(pass: GPURenderPassEncoder) {
    if (this.deleted) throw new Error("Mesh has been deleted.");
    if (!Number.isSafeInteger(this.instanceCount) || this.instanceCount < 1) throw new Error("Instance count must be a positive integer.");
    if (this.procedural) { pass.draw(this.count, this.instanceCount); return; }
    pass.setVertexBuffer(0, this.positions!);
    pass.setVertexBuffer(1, this.normals!);
    pass.setIndexBuffer(this.indices!, "uint32");
    pass.drawIndexed(this.count, this.instanceCount);
  }

  delete() {
    if (this.deleted) return;
    this.positions?.destroy();
    this.normals?.destroy();
    this.indices?.destroy();
    this.deleted = true;
  }
}
