import { WebGPURenderer, WebGPUUniforms, WebGPUProgram, WebGPUMesh, WebGPUDrawSet, WebGPUTexture, WebGPUComputeProgram, NONE, GLTFLoader } from '../build/esm/index.js';

const assert = (condition, message) => { if (!condition) throw new Error(message); };
const results = [];
const renderer = new WebGPURenderer();
const canvas = document.createElement('canvas');
let uniforms, mesh, program, draw, target, readback, volume;
try {
  await renderer.init(canvas);
  const device = renderer.getDevice();
  const errors = [];
  device.addEventListener('uncapturederror', event => errors.push(event.error.message));
  uniforms = new WebGPUUniforms(device, { scalar: 'f32', direction: 'vec3f', weight: 'f32', colours: { type: 'vec4f', count: 2 }, matrix: 'mat4x4f' });
  assert(uniforms.size === 128, 'Uniform packing: scalar, vec3, scalar, vec4 array, mat4');
  const fullscreen = `@vertex fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
    return vec4f(vec2f(f32((index << 1u) & 2u), f32(index & 2u)) * 2.0 - 1.0, 0.0, 1.0);
  }`;
  const fields = `struct Values { scalar: f32, direction: vec3f, weight: f32, colours: array<vec4f, 2>, matrix: mat4x4f }
    @group(0) @binding(0) var<uniform> values: Values;`;
  program = await WebGPUProgram.create(device, 'rgba8unorm', `${fullscreen}${fields}
    @fragment fn fragmentMain() -> @location(0) vec4f { return vec4f(values.scalar, values.direction.y, values.weight, values.colours[1].a); }
  `, { values: uniforms });
  program.cullFace = NONE;
  mesh = WebGPUMesh.fullscreen(device);
  draw = new WebGPUDrawSet(mesh, program);
  target = new WebGPUTexture(device, { size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  readback = device.createBuffer({ size: 256, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  for (const value of [0.25, 0.75]) {
    program.setUniform('values.scalar', value).setUniform('values.direction', [0, 0.5, 0]).setUniform('values.weight', 1).setUniform('values.colours', [0, 0, 0, 0, 0, 0, 0, 1]);
    const encoder = renderer.createEncoder();
    draw.encodePass(encoder, target.attachment());
    encoder.copyTextureToBuffer({ texture: target.texture }, { buffer: readback, bytesPerRow: 256 }, [1, 1]);
    renderer.submit(encoder);
    await readback.mapAsync(GPUMapMode.READ);
    const pixel = [...new Uint8Array(readback.getMappedRange()).slice(0, 4)];
    readback.unmap();
    assert(Math.abs(pixel[0] / 255 - value) < 0.01 && Math.abs(pixel[1] / 255 - 0.5) < 0.01 && pixel[2] === 255 && pixel[3] === 255, 'Named uniform readback mismatch');
  }
  results.push('Mesh + Program + DrawSet: named uniforms, alignment, repeated updates verified by GPU pixels');
  for (const [name, value] of [['values.missing', 1], ['missing.scalar', 1], ['values.direction', [1, 2]], ['values.weight', NaN]]) {
    let rejected = false;
    try { program.setUniform(name, value); } catch { rejected = true; }
    assert(rejected, `Invalid uniform must fail: ${name}`);
  }
  const counters = { writes: 0, groups: 0 };
  const write = device.queue.writeBuffer.bind(device.queue);
  const group = device.createBindGroup.bind(device);
  device.queue.writeBuffer = (...args) => { counters.writes++; return write(...args); };
  device.createBindGroup = (...args) => { counters.groups++; return group(...args); };
  const encoder = renderer.createEncoder();
  program.setUniform('values.scalar', 0.75);
  draw.encodePass(encoder, target.attachment());
  renderer.submit(encoder);
  await device.queue.onSubmittedWorkDone();
  device.queue.writeBuffer = write;
  device.createBindGroup = group;
  assert(counters.writes === 0 && counters.groups === 0, 'Unchanged uniforms must not upload or rebuild bindings');
  results.push('Validation and unchanged-uniform/bind-group reuse checks passed');

  const inferredCode = `${fullscreen}${fields.replace('@binding(0)', '@binding(3)')}
    /* Nested /* comment */ with fake @group(0) @binding(1) var<uniform> fake: Missing; */
    struct Extra { scalar: f32, tint: vec4<f32> }
    @binding(9) @group(0) var<uniform> extra: Extra;
    @fragment fn fragmentMain() -> @location(0) vec4f {
      return vec4f(values.scalar + extra.scalar, values.direction.y, values.colours[1].a, extra.tint.a);
    }
  `;
  const inferred = await WebGPUProgram.create(device, 'rgba8unorm', inferredCode);
  let borrowed, inferredDraw;

  try {
    assert(inferred.getUniforms('values').size === 128, 'Inferred WGSL packing must match explicit schema');
    inferred.cullFace = NONE;
    inferred.setUniform('values.scalar', 0.25).setUniform('extra.scalar', 0.25)
      .setUniform('direction', [0, 0.5, 0]).setUniform('tint', [0, 0, 0, 1])
      .setUniform('colours', [0, 0, 0, 0, 0, 0, 0, 1]);

    let ambiguous = false;
    try { inferred.setUniform('scalar', 1); } catch (error) { ambiguous = error.message.includes('Ambiguous'); }
    assert(ambiguous, 'Duplicate field names must require block.field');

    borrowed = await WebGPUProgram.create(device, 'rgba8unorm', inferredCode, {
      extra: inferred.getUniforms('extra'), values: inferred.getUniforms('values'),
    });
    borrowed.cullFace = NONE;
    inferredDraw = new WebGPUDrawSet(mesh, borrowed);

    const inferredEncoder = renderer.createEncoder();
    inferredDraw.encodePass(inferredEncoder, target.attachment());
    inferredEncoder.copyTextureToBuffer({ texture: target.texture }, { buffer: readback, bytesPerRow: 256 }, [1, 1]);
    renderer.submit(inferredEncoder);
    await readback.mapAsync(GPUMapMode.READ);
    const inferredPixel = [...new Uint8Array(readback.getMappedRange()).slice(0, 4)];
    readback.unmap();
    assert(inferredPixel[0] === 128 && inferredPixel[1] === 128 && inferredPixel[2] === 255 && inferredPixel[3] === 255, 'Inferred and shared uniforms must render at sparse, reordered bindings');

    let disposals = 0;
    const owned = inferred.getUniforms('values');
    const dispose = owned.dispose.bind(owned);
    owned.dispose = () => { disposals++; dispose(); };
    borrowed.delete();
    assert(disposals === 0, 'Borrowers must not dispose externally supplied uniform buffers');
    inferred.delete();
    inferred.delete();
    assert(disposals === 1, 'Program must release its inferred buffers exactly once');
  } finally {
    inferredDraw?.delete();
    borrowed?.delete();
    inferred.delete();
  }

  for (const member of ['unsupported: vec2i', '@align(32) padded: vec4f', 'weights: array<f32, 4>']) {
    let rejected = false;

    try {
      await WebGPUProgram.create(device, 'rgba8unorm', `${fullscreen}
        struct Unsupported { ${member} }
        @group(0) @binding(0) var<uniform> params: Unsupported;
        @fragment fn fragmentMain() -> @location(0) vec4f { return vec4f(1.0); }
      `);
    } catch (error) { rejected = error.message.includes('Cannot infer'); }

    assert(rejected, `Unsupported inferred layouts must fail clearly: ${member}`);
  }

  results.push('WGSL inference: sparse/reordered bindings, flat names, arrays, aliases, ambiguity, ownership and unsupported layouts verified');
  volume = new WebGPUTexture(device, { size: [1, 1, 1], dimension: '3d', format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC });
  const compute = await WebGPUComputeProgram.create(device, `${fields}
    @group(0) @binding(1) var output: texture_storage_3d<rgba16float, write>;
    @compute @workgroup_size(1) fn computeMain() { textureStore(output, vec3i(0), vec4f(values.scalar, 0.0, 0.0, 1.0)); }
  `, { values: uniforms, output: { texture: volume, dimension: '3d', storage: 'rgba16float' } });
  compute.setUniform('values.scalar', 0.5).setTexture('output', volume);
  const computeEncoder = renderer.createEncoder();
  compute.encode(computeEncoder, [1, 1, 1]);
  computeEncoder.copyTextureToBuffer({ texture: volume.texture }, { buffer: readback, bytesPerRow: 256 }, [1, 1, 1]);
  renderer.submit(computeEncoder);
  await readback.mapAsync(GPUMapMode.READ);
  assert(new Uint16Array(readback.getMappedRange())[0] === 0x3800, 'Named compute uniform must produce f16 0.5');
  readback.unmap();
  results.push('Compute named uniforms + storage texture: expected GPU output');

  const inferredCompute = await WebGPUComputeProgram.create(device, `${fields}
    @group(0) @binding(1) var output: texture_storage_3d<rgba16float, write>;
    @compute @workgroup_size(1) fn computeMain() { textureStore(output, vec3i(0), vec4f(values.scalar)); }
  `, { output: { texture: volume, dimension: '3d', storage: 'rgba16float' } });

  try {
    inferredCompute.setUniform('scalar', 0.25);
    const inferredEncoder = renderer.createEncoder();
    inferredCompute.encode(inferredEncoder, [1, 1, 1]);
    inferredEncoder.copyTextureToBuffer({ texture: volume.texture }, { buffer: readback, bytesPerRow: 256 }, [1, 1, 1]);
    renderer.submit(inferredEncoder);
    await readback.mapAsync(GPUMapMode.READ);
    assert(new Uint16Array(readback.getMappedRange())[0] === 0x3400, 'Inferred compute uniform must produce f16 0.25');
    readback.unmap();
  } finally { inferredCompute.delete(); }

  compute.delete();
  results.push('Compute inferred uniforms: expected GPU output');
  const binary = new ArrayBuffer(72);
  new Float32Array(binary).set([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const bufferURL = URL.createObjectURL(new Blob([binary]));
  const sceneURL = URL.createObjectURL(new Blob([JSON.stringify({ asset: { version: '2.0' }, buffers: [{ uri: bufferURL }], bufferViews: [{ buffer: 0, byteLength: 72 }], accessors: [{ bufferView: 0, count: 3, type: 'VEC3', componentType: 5126 }, { bufferView: 0, byteOffset: 36, count: 3, type: 'VEC3', componentType: 5126 }], meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 } }] }], nodes: [{ translation: [2, 0, 0], children: [1] }, { scale: [2, 1, 1], mesh: 0 }], scenes: [{ nodes: [0] }] })], { type: 'application/json' }));
  try {
    const geometry = await new GLTFLoader().loadGeometry(sceneURL);
    assert(geometry.positions[0] === 2 && geometry.positions[3] === 4 && geometry.indices.length === 3 && geometry.normals[2] === 1, 'Headless glTF hierarchy/accessor decoding mismatch');
  } finally { URL.revokeObjectURL(bufferURL); URL.revokeObjectURL(sceneURL); }
  results.push('Bolt glTF geometry loader: hierarchy transforms and non-indexed triangles without WebGL context');
  await device.queue.onSubmittedWorkDone();
  assert(errors.length === 0, errors.join('\n'));
  document.body.dataset.result = 'passed';
} catch (error) {
  results.push(`FAILED: ${error.stack}`);
  document.body.dataset.result = 'failed';
} finally {
  draw?.delete(); program?.delete(); mesh?.delete(); uniforms?.dispose(); target?.dispose(); volume?.dispose(); readback?.destroy(); renderer.dispose();
  document.querySelector('#result').textContent = results.join('\n');
}
