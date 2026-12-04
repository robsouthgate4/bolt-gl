import { WebGPUTexture, WebGPUBuffer, WebGPUBindings, WebGPUComputeProgram } from '../build/esm/index.js';
import { createVolumeDemo } from '../examples/compute-volume/volume.js';

const assert = (condition, message) => { if (!condition) throw new Error(message); };
const results = [];
const canvas = document.createElement('canvas');
canvas.style.cssText = 'width:8px;height:8px';
document.body.append(canvas);
let demo, target, readback, storage, uniform;
try {
  demo = await createVolumeDemo(canvas, 'rgba8unorm');
  const { device, renderer } = demo;
  const errors = [];
  device.addEventListener('uncapturederror', event => errors.push(event.error.message));
  target = new WebGPUTexture(device, { size: [8, 8], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  readback = device.createBuffer({ size: 256 * 8, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  for (const slice of [0.25, 0.75]) {
    await demo.draw(slice, target.attachment());
    const encoder = renderer.createEncoder();
    encoder.copyTextureToBuffer({ texture: target.texture }, { buffer: readback, bytesPerRow: 256 }, [8, 8]);
    renderer.submit(encoder);
    await readback.mapAsync(GPUMapMode.READ);
    const pixel = new Uint8Array(readback.getMappedRange()).slice(4 * 256 + 4 * 4, 4 * 256 + 4 * 4 + 4);
    readback.unmap();
    assert(Math.abs(pixel[0] / 255 - 4.5 / 8) < 0.01 && Math.abs(pixel[1] / 255 - 4.5 / 8) < 0.01, 'Compute volume XY sample mismatch');
    assert(Math.abs(pixel[2] / 255 - slice) < 0.01 && pixel[3] === 255, 'Compute volume slice mismatch');
  }
  results.push('compute → 3D texture → render: exact expected slice values');
  storage = new WebGPUBuffer(device, { size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
  uniform = new WebGPUBuffer(device, { size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  uniform.write(new Uint32Array([7, 0, 0, 0]));
  const bindings = new WebGPUBindings(device, [
    { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
  ], [{ binding: 0, resource: storage.binding() }, { binding: 1, resource: uniform.binding() }]);
  const compute = await WebGPUComputeProgram.create(device, `
    @group(0) @binding(0) var<storage, read_write> output: array<u32>;
    @group(0) @binding(1) var<uniform> input: vec4u;
    @compute @workgroup_size(4) fn computeMain(@builtin(global_invocation_id) index: vec3u) {
      output[index.x] = input.x + index.x;
    }
  `, [bindings]);
  const encoder = renderer.createEncoder();
  compute.encode(encoder, [1, 1, 1]);
  encoder.copyBufferToBuffer(storage.buffer, 0, readback, 0, 16);
  renderer.submit(encoder);
  await readback.mapAsync(GPUMapMode.READ);
  const values = [...new Uint32Array(readback.getMappedRange(), 0, 4)];
  readback.unmap();
  assert(values.join(',') === '7,8,9,10', 'Storage/uniform buffer compute mismatch');
  results.push('storage buffers + uniforms: expected compute values');
  let rejected = false;
  try { uniform.write(new Uint32Array([1]), 2); } catch { rejected = true; }
  assert(rejected, 'Misaligned upload must fail');
  rejected = false;
  try { compute.encode(renderer.createEncoder(), [device.limits.maxComputeWorkgroupsPerDimension + 1, 1, 1]); } catch { rejected = true; }
  assert(rejected, 'Out-of-range dispatch must fail');
  device.pushErrorScope('validation');
  rejected = false;
  try { await WebGPUComputeProgram.create(device, 'invalid shader'); } catch (error) { rejected = error.message.includes('Bolt compute'); }
  await device.popErrorScope();
  assert(rejected, 'Shader errors must include pipeline label');
  results.push('alignment, dispatch limits, shader diagnostics: passed');
  await device.queue.onSubmittedWorkDone();
  await new Promise(resolve => setTimeout(resolve, 50));
  assert(errors.length === 0, errors.join('\n'));
  target.dispose(); target.dispose();
  storage.dispose(); storage.dispose();
  uniform.dispose(); uniform.dispose();
  demo.dispose(); demo.dispose();
  results.push('idempotent cleanup and no uncaptured validation errors: passed');
  document.body.dataset.result = 'passed';
} catch (error) {
  results.push(`FAILED: ${error.stack}`);
  document.body.dataset.result = 'failed';
} finally {
  readback?.destroy(); target?.dispose(); storage?.dispose(); uniform?.dispose(); demo?.dispose();
  canvas.remove();
  document.querySelector('#result').textContent = results.join('\n');
}
