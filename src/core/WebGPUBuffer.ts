/// <reference types="@webgpu/types" />
export default class WebGPUBuffer {
  readonly buffer: GPUBuffer;
  readonly size: number;
  private disposed = false;

  constructor(readonly device: GPUDevice, descriptor: GPUBufferDescriptor) {
    if (!Number.isSafeInteger(descriptor.size) || descriptor.size <= 0)
      throw new Error("Buffer size must be a positive integer.");
    this.size = Math.ceil(descriptor.size / 4) * 4;
    this.buffer = device.createBuffer({ ...descriptor, size: this.size });
  }

  write(data: ArrayBufferView, offset = 0) {
    if (this.disposed) throw new Error("Buffer has been disposed.");
    if (!(this.buffer.usage & GPUBufferUsage.COPY_DST))
      throw new Error("Buffer writes require COPY_DST usage.");
    if (!Number.isSafeInteger(offset) || offset < 0 || offset % 4
      || data.byteLength % 4 || offset + data.byteLength > this.size)
      throw new Error("Buffer writes must fit and be aligned to four bytes.");
    this.device.queue.writeBuffer(this.buffer, offset, data.buffer, data.byteOffset, data.byteLength);
  }

  binding(offset = 0, size = this.size - offset): GPUBufferBinding {
    if (this.disposed) throw new Error("Buffer has been disposed.");
    return { buffer: this.buffer, offset, size };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.buffer.destroy();
  }
}
