import { WebGPURenderer, WebGPUBuffer, WebGPUTexture, WebGPUBindings, WebGPUComputeProgram, WebGPUFullscreenPass } from '../../build/esm/index.js';

export async function createVolumeDemo(canvas, format) {
  const renderer = new WebGPURenderer();
  let field, parameters;
  try {
    await renderer.init(canvas);
    const device = renderer.getDevice();
    field = new WebGPUTexture(device, {
      size: [16, 16, 16], dimension: '3d', format: 'rgba16float',
      usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
    });
    parameters = new WebGPUBuffer(device, { size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const computeBindings = new WebGPUBindings(device, [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, storageTexture: { access: 'write-only', format: 'rgba16float', viewDimension: '3d' } },
    ], [{ binding: 0, resource: field.view }]);
    const compute = await WebGPUComputeProgram.create(device, `
      @group(0) @binding(0) var field: texture_storage_3d<rgba16float, write>;
      @compute @workgroup_size(4, 4, 4)
      fn computeMain(@builtin(global_invocation_id) cell: vec3u) {
        let size = textureDimensions(field);
        if (any(cell >= size)) { return; }
        textureStore(field, cell, vec4f((vec3f(cell) + 0.5) / vec3f(size), 1.0));
      }
    `, [computeBindings]);
    const sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
    const bindings = new WebGPUBindings(device, [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', minBindingSize: 16 } },
    ], [{ binding: 0, resource: field.view }, { binding: 1, resource: sampler }, { binding: 2, resource: parameters.binding() }]);
    const render = await WebGPUFullscreenPass.create(device, `
      @group(0) @binding(0) var field: texture_3d<f32>;
      @group(0) @binding(1) var fieldSampler: sampler;
      @group(0) @binding(2) var<uniform> controls: vec4f;
      @vertex fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
        let corner = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
        return vec4f(corner * 2.0 - 1.0, 0.0, 1.0);
      }
      @fragment fn fragmentMain(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
        return textureSampleLevel(field, fieldSampler, vec3f(pixel.xy / controls.xy, controls.z), 0.0);
      }
    `, format || renderer.presentationFormat, [bindings]);
    let populated = false;
    return {
      renderer, device, compute, parameters,
      async draw(slice = 0.5, target) {
        parameters.write(new Float32Array([canvas.width, canvas.height, slice, 0]));
        const encoder = renderer.createEncoder();
        if (!populated) { compute.encode(encoder, [4, 4, 4]); populated = true; }
        render.encode(encoder, target || renderer.colorAttachment());
        renderer.submit(encoder);
        await device.queue.onSubmittedWorkDone();
      },
      dispose() { field.dispose(); parameters.dispose(); renderer.dispose(); },
    };
  } catch (error) {
    field?.dispose();
    parameters?.dispose();
    renderer.dispose();
    throw error;
  }
}
