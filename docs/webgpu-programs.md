# WebGPU Mesh, Program, DrawSet and named uniforms

WebGPU rendering uses the same composition as Bolt's WebGL renderer: a mesh owns
geometry, a program owns shader/pipeline state, and a draw set pairs the two.
The default normal/tint program remains backwards compatible. Custom WGSL can
now declare named resource blocks without constructing `WebGPUBindings` by hand.

```js
const device = renderer.getDevice();
const mesh = WebGPUMesh.fullscreen(device);
const program = await WebGPUProgram.create(device, renderer.presentationFormat, code, {
  image: { texture },
  imageSampler: { sampler: device.createSampler({ magFilter: 'linear' }) },
});
program.cullFace = NONE;
const draw = new WebGPUDrawSet(mesh, program);

program.setUniform('colour', [0.2, 0.6, 1, 1]);
program.setUniform('exposure', 1.5);
program.setTexture('image', replacementTexture);
const encoder = renderer.createEncoder();
draw.encodePass(encoder, renderer.colorAttachment());
renderer.submit(encoder);
```

`code` must provide `vertexMain` and `fragmentMain`. For this example, group 0
has `params` at binding 0, `image` at binding 1, and `imageSampler` at binding 2.
The uniform structure is `struct Parameters { colour: vec4f, exposure: f32 }`.
A fullscreen vertex shader uses `@builtin(vertex_index)` instead of vertex inputs.
Set culling explicitly for the triangle's winding. Mesh geometry programs use
position at location 0 and normal at location 1; custom matrix uniforms are the
caller's responsibility. They do not implicitly use the legacy MVP/tint block.

## Schema and packing

- Resource names match WGSL variables in group 0. Binding numbers come from WGSL,
  so object order does not matter and sparse binding numbers work. Textures and
  samplers still need explicit resources. There is no automatic GLSL translation.
- Omitted uniform blocks are allocated from their WGSL structs once at creation.
  A uniform-only shader can omit the resource map entirely in `create()`.
  Supported fields:
  `f32`, `i32`, `u32`, `vec2f`, `vec3f`, `vec4f`, `mat4x4f`.
- Fixed arrays use WGSL `array<vec4f, 3>` or `mat4x4f`, with literal counts.
  Generic float spellings such as `vec4<f32>` are accepted too. Inference does not
  support aliases, nested structs, constant expressions, `@align`/`@size` fields,
  or other array element types. Unsupported layouts fail instead of guessing.
  Supply an explicit `WebGPUUniforms` block when a manual layout is needed;
  its schema order must match WGSL. The existing supported types/array rules apply.
- Matrices are column-major, including Bolt/gl-matrix matrices. Arrays/matrices
  accept flattened numeric arrays or typed arrays, with an exact element count.
- The implementation handles byte offsets, alignment and trailing block padding.
  Unknown names, incorrect counts, non-finite values and out-of-range integers
  throw before GPU upload. Use `setUniform('field', value)` for unique field names.
  Duplicate names require `setUniform('block.field', value)`; qualified names
  always remain available. Flat-name lookup is cached, not reflected per frame.
- Blocks upload once when dirty; setting identical values does not upload.
  Texture changes replace the bind group lazily on the next use; unchanged
  textures do not recreate bind groups. Programs/pipelines are reused.
- `dimension: '3d'` selects a volume texture. `sampleType` and sampler `type` are
  available when filtering/depth requirements differ from the defaults.

Uniforms may be shared between render and compute programs. Supply shared scene
blocks explicitly, or borrow an inferred block with `program.getUniforms('params')`
and pass it as a resource to another program. Keep its owning program alive until
all borrowers finish using it. `program.delete()` releases only inferred blocks;
explicitly supplied blocks remain caller-owned. When two draws need different parameter values in the same
submission, give them distinct uniform blocks/programs: queue writes are not
per-draw snapshots. No dynamic-offset allocator is added. The legacy normal/tint
constructor and low-level `WebGPUBindings` path remain unchanged.

## Geometry and render passes

`new WebGPUMesh(device, geometry)` uploads a `RenderGeometry` as before.
`mesh.instanceCount = 11` repeats the geometry; WGSL can read `instance_index`.
`WebGPUMesh.fullscreen(device)` owns no geometry buffers and draws three vertices.
`draw.encode(pass, camera)` works in an existing render pass; resource-backed
programs do not require the legacy camera argument. `encodePass()` is a
convenience only for fullscreen draws without depth attachments. Geometry passes
must supply a `depth24plus` attachment, matching the existing geometry pipeline.

## Compute uses the same resource interface

```js
const compute = await WebGPUComputeProgram.create(device, cacheCode, {
  outputField: { texture: volume, dimension: '3d', storage: 'rgba16float' },
});
compute.setUniform('exposure', 2);
compute.setTexture('outputField', replacementVolume);
compute.encode(encoder, [12, 12, 12]);
```

The original array-of-`WebGPUBindings` overload remains available for existing
callers and more specialized layouts. Pass a resource map (including `{}`) for
inference; omitting it retains the low-level empty-binding compute path.
`compute.getUniforms()` and `compute.delete()` follow the render-program ownership
rules. Low-level resources are not removed.

## Static glTF geometry without a WebGL context

```js
const geometry = await new GLTFLoader().loadGeometry('/models/person/scene.gltf');
const mesh = new WebGPUMesh(device, geometry);
```

This path reads static, uncompressed glTF 2.0 JSON/binary buffers, applies selected
scene hierarchy transforms and inverse-transpose normals, and merges triangle
primitives into `RenderGeometry`. Interleaved strides and indexed/non-indexed
geometry are supported. Normals are required. It rejects skins, morph targets,
sparse/normalized accessors and required extensions. It does not import material
textures, animate nodes or implement `.glb`. Existing `GLTFLoader.load()` remains
the full WebGL scene/material path and retains its previous behaviour.

## Ownership and checks

Delete draw sets, programs and meshes separately. Programs release inferred blocks;
explicit blocks and textures can be shared and must be disposed by their owner.
Renderer disposal destroys its device,
not externally managed objects in a reusable global cache. Keep resources alive
until their submitted GPU work completes.

Build and serve Bolt, then open `tests/programs.html` for bounded GPU readback
checks of named uniforms/alignment, WGSL inference, sparse/reordered bindings,
ambiguous names, buffer ownership, unsupported layouts, dirty-state reuse, named
compute/storage resources and headless glTF decoding. `tests/renderers.html` and
`tests/compute.html` cover the existing scene and low-level compute interfaces.

## Animated glTF geometry

`await new GLTFLoader().loadAnimatedGeometry(url)` loads uncompressed, external-
buffer glTF 2.0 skins without creating a WebGL context. The result contains a
`RenderGeometry`, `coordinates`, four `joints`/`weights` per vertex, named `clips`
and a flat `matrices` palette. Call `update(seconds, clipName, loop)` before
uploading the palette to the GPU. Playback uses seconds, quaternion slerp and
LINEAR/STEP TRS channels. Negative time wraps; nonlooping playback clamps.

Positions and normals remain in mesh bind space. Each palette matrix is joint
world transform multiplied by inverse bind; do not multiply the mesh node's
transform a second time. Concatenated skins use joint offsets matching `joints`.
Apply the application model transform after skinning. The shader must transform
normals with the inverse-transpose of the blended transform.

UV and skin attributes follow the same merged scene traversal as the geometry.
Choose vertex buffers, storage buffers or vertex lookup textures in the material;
the loader does not own GPU resources. Static `loadGeometry()` and the existing
WebGL `load()` API are unchanged. This path rejects CUBICSPLINE animation, morph
targets, non-triangle primitives and unskinned mesh nodes rather than silently
dropping animation data. It does not load materials.
