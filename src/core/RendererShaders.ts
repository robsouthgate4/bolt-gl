export const normalWGSL = `
struct Uniforms { mvp: mat4x4f, color: vec4f }
@group(0) @binding(0) var<uniform> uniforms: Uniforms;
struct Output { @builtin(position) position: vec4f, @location(0) color: vec3f }
@vertex fn vertexMain(@location(0) position: vec3f, @location(1) normal: vec3f) -> Output {
  var out: Output;
  out.position = uniforms.mvp * vec4f(position, 1.0);
  // Bolt cameras use OpenGL's [-1, 1] depth. WebGPU uses [0, 1].
  out.position.z = (out.position.z + out.position.w) * 0.5;
  out.color = (normal * 0.5 + 0.5) * uniforms.color.rgb;
  return out;
}
@fragment fn fragmentMain(in: Output) -> @location(0) vec4f {
  return vec4f(in.color, uniforms.color.a);
}`;

export const normalVertexGLSL = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat4 projection;
uniform mat4 view;
uniform mat4 model;
uniform vec3 color;
out vec3 faceColor;
void main() {
  gl_Position = projection * view * model * vec4(position, 1.0);
  faceColor = (normal * 0.5 + 0.5) * color;
}`;
export const normalFragmentGLSL = `#version 300 es
precision highp float;
in vec3 faceColor;
out vec4 outColor;
void main() { outColor = vec4(faceColor, 1.0); }`;
