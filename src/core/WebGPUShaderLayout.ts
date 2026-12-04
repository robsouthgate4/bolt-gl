import { UniformType, WebGPUUniformSchema } from "./WebGPUUniforms";

export default class WebGPUShaderLayout {
  readonly bindings = new Map<string, { binding: number; uniform?: string }>();
  private code: string;

  constructor(code: string) {
    let source = "";
    let depth = 0;

    for (let index = 0; index < code.length; index++) {
      const pair = code.slice(index, index + 2);

      if (pair === "/*") {
        depth++;
        source += " ";
        index++;
      } else if (depth && pair === "*/") {
        depth--;
        index++;
      } else if (!depth && pair === "//") {
        while (index < code.length && code[index] !== "\n") index++;
        source += "\n";
      } else if (!depth || code[index] === "\n") {
        source += code[index];
      }
    }

    if (depth) throw new Error("Unclosed WGSL comment.");
    code = source;
    this.code = code;
    const declarations = /((?:@\w+\s*\([^)]*\)\s*)+)var\s*(?:<\s*(\w+)\s*>)?\s*(\w+)\s*:\s*([^;]+);/g;
    let match: RegExpExecArray | null;

    while ((match = declarations.exec(code))) {
      const group = /@group\s*\(\s*(\d+)\s*\)/.exec(match[1]);
      const binding = /@binding\s*\(\s*(\d+)\s*\)/.exec(match[1]);
      if (!group || !binding) continue;
      if (Number(group[1]) !== 0) throw new Error("Named resources support WGSL group 0 only. Use explicit bindings for other groups.");

      this.bindings.set(match[3], { binding: Number(binding[1]), uniform: match[2] === "uniform" ? match[4].trim() : undefined });
    }
  }

  uniformSchema(name: string): WebGPUUniformSchema {
    const type = this.bindings.get(name)?.uniform;
    const structure = type && new RegExp(`\\bstruct\\s+${type}\\s*\\{([^}]*)\\}`).exec(this.code);
    if (!structure) throw new Error(`Cannot infer uniform block ${name}. Supply explicit WebGPUUniforms.`);

    const schema: WebGPUUniformSchema = {};
    const members = structure[1].replace(/vec([234])\s*<\s*f32\s*>/g, "vec$1f").replace(/mat4x4\s*<\s*f32\s*>/g, "mat4x4f");

    for (const member of members.split(/,(?![^<]*>)/).map(value => value.trim()).filter(Boolean)) {
      const field = /^(\w+)\s*:\s*(f32|i32|u32|vec2f|vec3f|vec4f|mat4x4f)$/.exec(member);
      const array = /^(\w+)\s*:\s*array\s*<\s*(vec4f|mat4x4f)\s*,\s*(\d+)\s*>$/.exec(member);

      if (field) schema[field[1]] = field[2] as UniformType;
      else if (array) schema[array[1]] = { type: array[2] as UniformType, count: Number(array[3]) };
      else throw new Error(`Cannot infer ${name}: ${member}. Supply explicit WebGPUUniforms for unsupported layouts.`);
    }

    return schema;
  }
}
