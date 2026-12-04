/// <reference types="@webgpu/types" />
import WebGPUBindings from "./WebGPUBindings";
import WebGPUResources, { WebGPUResourceMap } from "./WebGPUResources";
import WebGPUTexture from "./WebGPUTexture";

export default class WebGPUComputeProgram {
  private resources?: WebGPUResources;
  private constructor(
    readonly device: GPUDevice,
    readonly pipeline: GPUComputePipeline,
    readonly bindings: WebGPUBindings[],
    readonly label: string
  ) {}

  static async create(
    device: GPUDevice,
    code: string,
    bindings: WebGPUBindings[] | WebGPUResourceMap = [],
    entryPoint = "computeMain",
    label = "Bolt compute"
  ) {
    const resources = Array.isArray(bindings) ? undefined : new WebGPUResources(device, bindings, GPUShaderStage.COMPUTE, label, code);

    try {
      bindings = resources ? [resources.bindings] : bindings as WebGPUBindings[];
      if (bindings.some(binding => binding.device !== device))
        throw new Error("Compute bindings must belong to the pipeline device.");

      const module = device.createShaderModule({ label, code });
      const info = await module.getCompilationInfo();
      const errors = info.messages.filter(message => message.type === "error");
      if (errors.length) throw new Error(`${label}: ${errors.map(error => `${error.lineNum}:${error.linePos} ${error.message}`).join("\n")}`);

      const pipeline = await device.createComputePipelineAsync({
        label,
        layout: device.createPipelineLayout({ bindGroupLayouts: bindings.map(binding => binding.layout) }),
        compute: { module, entryPoint },
      });

      const program = new WebGPUComputeProgram(device, pipeline, bindings, label);
      program.resources = resources;

      return program;
    } catch (error) {
      resources?.dispose();
      throw error;
    }
  }

  encode(encoder: GPUCommandEncoder, workgroups: [number, number, number], timestampWrites?: GPUComputePassTimestampWrites) {
    if (workgroups.some(count => !Number.isInteger(count) || count < 1
      || count > this.device.limits.maxComputeWorkgroupsPerDimension))
      throw new Error("Compute dispatch dimensions are outside device limits.");
    this.resources?.flush();
    const pass = encoder.beginComputePass({ label: this.label, timestampWrites });
    pass.setPipeline(this.pipeline);
    this.bindings.forEach((binding, index) => binding.bind(pass, index));
    pass.dispatchWorkgroups(...workgroups);
    pass.end();
  }

  setUniform(name: string, value: number | ArrayLike<number>) {
    if (!this.resources) throw new Error("Named uniforms require named resources.");
    this.resources.setUniform(name, value);
    return this;
  }

  setTexture(name: string, texture: WebGPUTexture) {
    if (!this.resources) throw new Error("Named textures require named resources.");
    this.resources.setTexture(name, texture);
    return this;
  }

  getUniforms(name: string) {
    if (!this.resources) throw new Error("Named uniforms require named resources.");
    return this.resources.getUniforms(name);
  }

  delete() {
    this.resources?.dispose();
  }
}
