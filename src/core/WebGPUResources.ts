/// <reference types="@webgpu/types" />
import WebGPUBindings from "./WebGPUBindings";
import WebGPUTexture from "./WebGPUTexture";
import WebGPUUniforms from "./WebGPUUniforms";
import WebGPUShaderLayout from "./WebGPUShaderLayout";

type TextureResource = { texture: WebGPUTexture; dimension?: GPUTextureViewDimension; sampleType?: GPUTextureSampleType; storage?: GPUTextureFormat };
type SamplerResource = { sampler: GPUSampler; type?: GPUSamplerBindingType };
export type WebGPUResourceMap = Record<string, WebGPUUniforms | TextureResource | SamplerResource>;

export default class WebGPUResources {
  readonly bindings: WebGPUBindings;
  private entries: [string, WebGPUUniforms | TextureResource | SamplerResource][];
  private dirty = false;
  private owned: WebGPUUniforms[] = [];
  private indices: number[];
  private uniformBlocks = new Map<string, WebGPUUniforms | null>();

  constructor(readonly device: GPUDevice, resources: WebGPUResourceMap, visibility: GPUShaderStageFlags, label: string, code?: string) {
    const shader = code === undefined ? undefined : new WebGPUShaderLayout(code);
    resources = { ...resources };

    try {
      if (shader) {
        for (const [name, declaration] of shader.bindings) {
          if (resources[name]) continue;
          if (!declaration.uniform) throw new Error(`Missing shader resource: ${name}.`);

          const uniforms = new WebGPUUniforms(device, shader.uniformSchema(name), `${label}: ${name}`);
          this.owned.push(uniforms);
          resources[name] = uniforms;
        }
      }

      this.entries = Object.entries(resources).map(([name, resource]) => [name, resource instanceof WebGPUUniforms ? resource : { ...resource }]);
      this.indices = this.entries.map(([name], index) => {
        if (!shader) return index;
        const declaration = shader.bindings.get(name);
        if (!declaration) throw new Error(`Unknown shader resource: ${name}.`);
        return declaration.binding;
      });

      for (const [, resource] of this.entries) {
        if (!(resource instanceof WebGPUUniforms)) continue;

        for (const name of resource.names) {
          this.uniformBlocks.set(name, this.uniformBlocks.has(name) ? null : resource);
        }
      }

      const layout = this.entries.map(([, resource], index): GPUBindGroupLayoutEntry => {
        const binding = this.indices[index];

        if (resource instanceof WebGPUUniforms) {
          if (resource.device !== device) throw new Error("Uniforms belong to another device.");
          return { binding, visibility, buffer: { type: "uniform", minBindingSize: resource.size } };
        }

        if ("texture" in resource) {
          if (resource.texture.device !== device) throw new Error("Texture belongs to another device.");
          if (resource.storage) return { binding, visibility, storageTexture: { access: "write-only", format: resource.storage, viewDimension: resource.dimension || "2d" } };
          return { binding, visibility, texture: { sampleType: resource.sampleType || "float", viewDimension: resource.dimension || "2d" } };
        }

        return { binding, visibility, sampler: { type: resource.type || "filtering" } };
      });

      this.bindings = new WebGPUBindings(device, layout, this.resources(), label);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  private resources(): GPUBindGroupEntry[] {
    return this.entries.map(([, resource], index) => ({ binding: this.indices[index], resource: resource instanceof WebGPUUniforms
      ? resource.binding() : "texture" in resource ? resource.texture.view : resource.sampler }));
  }

  setUniform(name: string, value: number | ArrayLike<number>) {
    const separator = name.indexOf(".");

    if (separator !== -1) {
      this.getUniforms(name.slice(0, separator)).setUniform(name.slice(separator + 1), value);
      return this;
    }

    const block = this.uniformBlocks.get(name);
    if (!block) throw new Error(`${block === null ? "Ambiguous" : "Unknown"} uniform: ${name}. Use block.field.`);
    block.setUniform(name, value);
    return this;
  }

  getUniforms(name: string) {
    const resource = this.entries.find(([key]) => key === name)?.[1];
    if (!(resource instanceof WebGPUUniforms)) throw new Error(`Unknown uniform block: ${name}.`);
    return resource;
  }

  dispose() {
    for (const uniforms of this.owned) uniforms.dispose();
    this.owned = [];
  }

  setTexture(name: string, texture: WebGPUTexture) {
    const resource = this.entries.find(([key]) => key === name)?.[1];
    if (!resource || resource instanceof WebGPUUniforms || !("texture" in resource)) throw new Error(`Unknown texture: ${name}.`);
    if (texture.device !== this.device) throw new Error("Texture belongs to another device.");
    if (resource.texture !== texture) { resource.texture = texture; this.dirty = true; }
    return this;
  }

  flush() {
    for (const [, resource] of this.entries) if (resource instanceof WebGPUUniforms) resource.flush();
    if (this.dirty) { this.bindings.update(this.resources()); this.dirty = false; }
  }
}
