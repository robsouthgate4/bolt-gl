# WebGPU compute in Bolt

For the higher-level Mesh → Program → DrawSet workflow with named `setUniform()`
and `setTexture()`, see [WebGPU programs](webgpu-programs.md). The lower-level
binding and fullscreen-pass interfaces described here remain supported.

The existing `WebGPURenderer` scene API remains available. Advanced passes use
the same device with explicit command encoding and one submission. The WebGL
backend does not implement compute. GLSL materials are not translated to WGSL.

## Start with the example

From the Bolt repository:

```sh
npm run build
python3 -m http.server 5174 --bind 127.0.0.1
```

Open `http://localhost:5174/examples/compute-volume/` in a browser with WebGPU.
Compute fills a 16³ colour volume once. A fragment shader samples different slices
of that same texture when the slider changes. No CPU transfer connects the passes,
and there is no animation loop.

Correctness checks: `http://localhost:5174/tests/compute.html`. Existing scene
renderer checks: `http://localhost:5174/tests/renderers.html`. The compute checks
read back a small *test output* to assert expected values; the example's rendering
path does not read back the volume.

## Classes and ownership

| Class | Responsibility | Lifetime |
| --- | --- | --- |
| `WebGPURenderer` | Device/canvas setup, existing scene draws, explicit encoder creation/submission and canvas attachment | `dispose()` releases its own resources and device |
| `WebGPUBuffer` | Native buffer, aligned uploads and binding descriptors | Caller calls `dispose()` |
| `WebGPUTexture` | Native texture/default view; optional render-attachment descriptor | Caller calls `dispose()`; replace on resize |
| `WebGPUBindings` | Explicit bind-group layout and current bind group | Native objects are garbage collected; `update()` replaces resource bindings |
| `WebGPUComputeProgram` | Async WGSL compute pipeline creation and dispatch encoding | Retain/reuse pipeline; native objects are garbage collected |
| `WebGPUFullscreenPass` | Async fullscreen WGSL render pipeline and pass encoding | Retain/reuse pipeline; native objects are garbage collected |

The renderer does not track resources created independently by these wrappers.
Dispose owned buffers/textures before destroying the renderer. Disposal of resource
wrappers is idempotent. Buffers and textures expose their native objects for copies,
test readbacks, advanced views or APIs outside this deliberately small abstraction.

`WebGPUProgram`, `WebGPUMesh` and `WebGPUDrawSet` continue to serve the existing
mesh/scene path. `WebGPUProgram` still uses its original fixed material layout.
`WebGPUFullscreenPass` provides explicit arbitrary bindings for image/volume passes;
this work does not implement a general custom-mesh material redesign.

## A frame, step by step

```js
import {
  WebGPURenderer, WebGPUTexture, WebGPUBindings,
  WebGPUComputeProgram, WebGPUFullscreenPass,
} from 'bolt-gl';

const renderer = new WebGPURenderer();
await renderer.init(canvas);
const device = renderer.getDevice();
```

1. Create resources on this device with all required usage flags. A compute-written,
   sampled volume needs `STORAGE_BINDING | TEXTURE_BINDING`, a compatible format,
   and a `3d` texture/view. Add copy usage only when it is needed.
2. Create `WebGPUBindings(device, layoutEntries, resourceEntries, label)` separately
   for each pipeline layout. Compute uses a storage-texture binding, while a render
   shader samples the same texture through a sampled-texture binding and sampler.
3. Await `WebGPUComputeProgram.create(device, wgsl, bindings, entryPoint, label)`.
   Compilation diagnostics include the shader label and source location. The
   default entry point is `computeMain`.
4. Await `WebGPUFullscreenPass.create(device, wgsl, targetFormat, bindings, label)`.
   WGSL must provide `vertexMain` and `fragmentMain`; the vertex shader constructs
   a fullscreen triangle from `vertex_index`, with no mesh buffers.
5. Upload changed uniforms, then encode passes and submit:

```js
const encoder = renderer.createEncoder('Lighting and presentation');
compute.encode(encoder, [groupsX, groupsY, groupsZ]);
render.encode(encoder, renderer.colorAttachment());
renderer.submit(encoder);
```

Dispatch dimensions are **workgroup counts**, not total invocation counts. A
`@workgroup_size(4,4,4)` shader covering a volume of size N uses
`ceil(N / 4)` groups on each axis and bounds-checks its invocation coordinates.

Every helper ends its own pass but does not finish or submit the encoder. Storage
writes and later sampled reads occur in separate passes on the same device.
WebGPU handles the resource transitions/dependencies. Native WebGPU validation
still applies to usage conflicts, formats, alignment and device ownership.

## Uniforms, targets and resizing

```js
const uniforms = new WebGPUBuffer(device, {
  size: 16,
  usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
});
uniforms.write(new Float32Array([width, height, slice, 0]));
```

The wrapper rounds allocation size to four bytes and validates write alignment and
bounds. WGSL struct layout, storage/uniform binding alignment and device limits
remain the caller's responsibility. A uniform `vec3f` does not imply that every
following field can be packed at arbitrary offsets; use explicit layouts.

An offscreen `WebGPUTexture` with `RENDER_ATTACHMENT` usage can supply
`target.attachment()` to a fullscreen pass. Its format must match the pipeline.
On resize, create replacement textures and call `bindings.update(newEntries)`.
Do not rebuild pipelines unless their formats/layouts actually change.

## Submission and lifecycle

The traditional `renderer.draw(scene)` remains a convenience operation that
submits internally. The explicit-pass API is a separate route; do not wrap a
traditional draw inside another encoder and expect it to join that submission.

Use fresh canvases when switching WebGL/WebGPU context types. Handle rejected
adapter/device initialization. Observe `device.lost` and `uncapturederror` in the
application, stop scheduling after failures, and recreate resources on recovery.
This backend reports device loss; it does not automatically reconstruct scenes.

For interactive applications, coalesce changes and bound submitted work. The
atmosphere example waits for `queue.onSubmittedWorkDone()` before issuing the
next animated frame. This intentionally trades some throughput for low background
GPU pressure. Other applications can choose a different bounded scheduling policy.

## Optional timing

`renderer.init(canvas, { timestampQueries: true })` requests `timestamp-query`
only when the adapter supports it. Query `device.features` before allocating
timestamp resources. Both pass classes accept optional native `timestampWrites`.

Pass intervals can overlap on real hardware; do not add them and call the result
frame time. Measure the span from the first relevant pass start to final pass end.
Measure cache rebuilds and steady rendering separately. CPU submission duration
is not a substitute for GPU timing. Avoid timer mapping/readback on ordinary
rendering frames.

## Verified scope

The browser checks exercise actual storage-buffer computation, uniform uploads,
3D storage-texture writes, filtered render sampling, test readback, invalid dispatch,
shader diagnostics and idempotent resource cleanup. Existing WebGL/WebGPU scene
checks also pass on the tested Apple Metal adapter.

This is a small compute/image-pass foundation, not complete WebGL feature parity.
There is no WebGL resource-sharing bridge, automatic shader translation, general
frame graph, automatic recovery, neural runtime or built-in model trainer.
