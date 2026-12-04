/// <reference types="@webgpu/types" />
export default class WebGPUBindings {
  readonly layout: GPUBindGroupLayout;
  private group: GPUBindGroup;

  constructor(
    readonly device: GPUDevice,
    entries: GPUBindGroupLayoutEntry[],
    resources: GPUBindGroupEntry[],
    readonly label = "Bolt bindings"
  ) {
    this.layout = device.createBindGroupLayout({ label, entries });
    this.group = this.createGroup(resources);
  }

  private createGroup(entries: GPUBindGroupEntry[]) {
    return this.device.createBindGroup({ label: this.label, layout: this.layout, entries });
  }

  update(resources: GPUBindGroupEntry[]) {
    this.group = this.createGroup(resources);
  }

  bind(pass: GPUComputePassEncoder | GPURenderPassEncoder, index = 0) {
    pass.setBindGroup(index, this.group);
  }
}
