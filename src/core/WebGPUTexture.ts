/// <reference types="@webgpu/types" />
export default class WebGPUTexture {
  readonly texture: GPUTexture;
  readonly view: GPUTextureView;
  private disposed = false;

  constructor(readonly device: GPUDevice, descriptor: GPUTextureDescriptor) {
    this.texture = device.createTexture(descriptor);
    this.view = this.texture.createView();
  }

  attachment(clearValue: GPUColor = [0, 0, 0, 0]): GPURenderPassColorAttachment {
    if (this.disposed) throw new Error("Texture has been disposed.");
    return { view: this.view, clearValue, loadOp: "clear", storeOp: "store" };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.texture.destroy();
  }
}
