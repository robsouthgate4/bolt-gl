/// <reference types="@webgpu/types" />
import WebGPUBindings from "./WebGPUBindings";

export default class WebGPUFullscreenPass {
  private constructor(
    readonly pipeline: GPURenderPipeline,
    readonly bindings: WebGPUBindings[],
    readonly label: string
  ) {}

  static async create(
    device: GPUDevice,
    code: string,
    format: GPUTextureFormat,
    bindings: WebGPUBindings[] = [],
    label = "Bolt fullscreen"
  ) {
    if (bindings.some(binding => binding.device !== device))
      throw new Error("Render bindings must belong to the pipeline device.");
    const module = device.createShaderModule({ label, code });
    const info = await module.getCompilationInfo();
    const errors = info.messages.filter(message => message.type === "error");
    if (errors.length) throw new Error(`${label}: ${errors.map(error => `${error.lineNum}:${error.linePos} ${error.message}`).join("\n")}`);
    const pipeline = await device.createRenderPipelineAsync({
      label,
      layout: device.createPipelineLayout({ bindGroupLayouts: bindings.map(binding => binding.layout) }),
      vertex: { module, entryPoint: "vertexMain" },
      fragment: { module, entryPoint: "fragmentMain", targets: [{ format }] },
      primitive: { topology: "triangle-list" },
    });
    return new WebGPUFullscreenPass(pipeline, bindings, label);
  }

  encode(encoder: GPUCommandEncoder, target: GPURenderPassColorAttachment, timestampWrites?: GPURenderPassTimestampWrites) {
    const pass = encoder.beginRenderPass({ label: this.label, colorAttachments: [target], timestampWrites });
    pass.setPipeline(this.pipeline);
    this.bindings.forEach((binding, index) => binding.bind(pass, index));
    pass.draw(3);
    pass.end();
  }
}
