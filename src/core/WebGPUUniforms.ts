/// <reference types="@webgpu/types" />
import WebGPUBuffer from "./WebGPUBuffer";

export type UniformType = "f32" | "i32" | "u32" | "vec2f" | "vec3f" | "vec4f" | "mat4x4f";
export type WebGPUUniformSchema = Record<string, UniformType | { type: UniformType; count: number }>;

export default class WebGPUUniforms extends WebGPUBuffer {
  private fields: Map<string, { offset: number; count: number; type: UniformType }>;
  private data: ArrayBuffer;
  private dirty = true;

  constructor(device: GPUDevice, schema: WebGPUUniformSchema, label = "Bolt uniforms") {
    const fields = new Map<string, { offset: number; count: number; type: UniformType }>();
    const sizes = { f32: 1, i32: 1, u32: 1, vec2f: 2, vec3f: 3, vec4f: 4, mat4x4f: 16 };
    let size = 0;
    for (const [name, definition] of Object.entries(schema)) {
      const type = typeof definition === "string" ? definition : definition.type;
      const count = typeof definition === "string" ? 1 : definition.count;
      const width = sizes[type];
      if (!width || !Number.isSafeInteger(count) || count < 1)
        throw new Error(`Invalid uniform definition: ${name}.`);
      if (typeof definition !== "string" && !["vec4f", "mat4x4f"].includes(type))
        throw new Error("Uniform arrays support vec4f and mat4x4f elements.");
      const alignment = width === 1 ? 4 : width === 2 ? 8 : 16;
      size = Math.ceil(size / alignment) * alignment;
      fields.set(name, { offset: size, count: width * count, type });
      size += width * count * 4;
    }
    if (!fields.size) throw new Error("Uniform schema cannot be empty.");
    super(device, { label, size: Math.ceil(size / 16) * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.fields = fields;
    this.data = new ArrayBuffer(this.size);
  }

  setUniform(name: string, value: number | ArrayLike<number>) {
    const field = this.fields.get(name);
    if (!field) throw new Error(`Unknown uniform: ${name}.`);
    const values = typeof value === "number" ? [value] : Array.from(value);
    if (values.length !== field.count || values.some(candidate => !Number.isFinite(candidate)))
      throw new Error(`Uniform ${name} requires ${field.count} finite values.`);
    if (field.type === "i32" || field.type === "u32") {
      const minimum = field.type === "u32" ? 0 : -2147483648;
      const maximum = field.type === "u32" ? 4294967295 : 2147483647;
      if (values.some(candidate => !Number.isInteger(candidate) || candidate < minimum || candidate > maximum))
        throw new Error(`Uniform ${name} requires ${field.type} values.`);
    } else if (values.some(candidate => !Number.isFinite(Math.fround(candidate)))) {
      throw new Error(`Uniform ${name} exceeds f32 range.`);
    }
    const View = field.type === "i32" ? Int32Array : field.type === "u32" ? Uint32Array : Float32Array;
    const target = new View(this.data, field.offset, field.count);
    if (values.some((candidate, index) => target[index] !== (View === Float32Array ? Math.fround(candidate) : candidate))) {
      target.set(values);
      this.dirty = true;
    }
    return this;
  }

  get names() {
    return Array.from(this.fields.keys());
  }

  flush() {
    if (!this.dirty) return;
    this.write(new Uint8Array(this.data));
    this.dirty = false;
  }
}
