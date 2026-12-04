/// <reference types="@webgpu/types" />
import { BACK, FRONT, NONE } from "./Constants";
import WebGPUMesh from "./WebGPUMesh";
import { normalWGSL } from "./RendererShaders";
import WebGPUResources, { WebGPUResourceMap } from "./WebGPUResources";
import WebGPUTexture from "./WebGPUTexture";

/** WGSL counterpart of Program. Pipeline variants encode per-draw render state. */
export default class WebGPUProgram {
  transparent = false;
  cullFace: number = BACK;
  color: [number, number, number] = [1, 1, 1];
  opacity = 1;
  readonly bindGroupLayout: GPUBindGroupLayout;
  private module: GPUShaderModule;
  private layout: GPUPipelineLayout;
  private pipelines = new Map<string, GPURenderPipeline>();
  readonly resources?: WebGPUResources;

  static async create(device: GPUDevice, format: GPUTextureFormat, code: string, resources: WebGPUResourceMap = {}, label = "Bolt program") {
    const program = new WebGPUProgram(device, format, code, resources);

    try {
      const info = await program.module.getCompilationInfo();
      const errors = info.messages.filter(message => message.type === "error");
      if (errors.length) throw new Error(`${label}: ${errors.map(error => `${error.lineNum}:${error.linePos} ${error.message}`).join("\n")}`);

      return program;
    } catch (error) {
      program.delete();
      throw error;
    }
  }

  constructor(
    readonly device: GPUDevice,
    readonly format: GPUTextureFormat,
    code = normalWGSL,
    resources?: WebGPUResourceMap
  ) {
    this.module = device.createShaderModule({ code });
    if (resources) this.resources = new WebGPUResources(device, resources, GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, "Bolt program resources", code);
    if (this.resources) {
      this.bindGroupLayout = this.resources.bindings.layout;
      this.layout = device.createPipelineLayout({ bindGroupLayouts: [this.bindGroupLayout] });
      return;
    }
    this.bindGroupLayout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: "uniform", minBindingSize: 80 },
        },
      ],
    });
    this.layout = device.createPipelineLayout({
      bindGroupLayouts: [this.bindGroupLayout],
    });
  }

  use(pass: GPURenderPassEncoder, mesh: WebGPUMesh) {
    if (![BACK, FRONT, NONE].includes(this.cullFace))
      throw new Error("Unsupported cull face.");
    const key = [
      mesh.procedural,
      mesh.depthTest,
      mesh.depthWrite,
      this.transparent,
      this.cullFace,
    ].join(":");
    let pipeline = this.pipelines.get(key);
    if (!pipeline) {
      pipeline = this.device.createRenderPipeline({
        layout: this.layout,
        vertex: {
          module: this.module,
          entryPoint: "vertexMain",
          buffers: mesh.procedural ? [] : [0, 1].map((shaderLocation) => ({
            arrayStride: 12,
            attributes: [
              { shaderLocation, offset: 0, format: "float32x3" as const },
            ],
          })),
        },
        fragment: {
          module: this.module,
          entryPoint: "fragmentMain",
          targets: [
            {
              format: this.format,
              blend: this.transparent
                ? {
                    color: {
                      srcFactor: "src-alpha",
                      dstFactor: "one-minus-src-alpha",
                    },
                    alpha: {
                      srcFactor: "one",
                      dstFactor: "one-minus-src-alpha",
                    },
                  }
                : undefined,
            },
          ],
        },
        primitive: {
          topology: "triangle-list",
          cullMode:
            this.cullFace === NONE
              ? "none"
              : this.cullFace === FRONT
              ? "front"
              : "back",
        },
        depthStencil: mesh.procedural ? undefined : {
          format: "depth24plus",
          depthWriteEnabled: mesh.depthTest && mesh.depthWrite,
          depthCompare: mesh.depthTest ? "less" : "always",
        },
      });
      this.pipelines.set(key, pipeline);
    }
    pass.setPipeline(pipeline);
    if (this.resources) {
      this.resources.flush();
      this.resources.bindings.bind(pass);
    }
  }

  setUniform(name: string, value: number | ArrayLike<number>) {
    if (!this.resources) throw new Error("Named uniforms require a resource-backed program.");
    this.resources.setUniform(name, value);
    return this;
  }

  setTexture(name: string, texture: WebGPUTexture) {
    if (!this.resources) throw new Error("Named textures require a resource-backed program.");
    this.resources.setTexture(name, texture);
    return this;
  }

  getUniforms(name: string) {
    if (!this.resources) throw new Error("Named uniforms require a resource-backed program.");
    return this.resources.getUniforms(name);
  }

  delete() {
    this.resources?.dispose();
    this.pipelines.clear();
  }
}
