# 🚀 Bolt WebGL Framework

Bolt is a modern, lightweight WebGL2 framework designed for high-performance graphics applications and creative coding. It provides a clean, intuitive API while maintaining low-level control over WebGL operations.

## ✨ Features

- **WebGL2 Support**: Full WebGL2 implementation with modern features
- **🏃 Performance Focused**: Optimized for high-performance graphics applications
- **🎨 Flexible Rendering Pipeline**: Easy-to-use abstractions for complex WebGL operations
- **🖼️ Advanced Texture Support**: 
  - 2D Textures
  - 3D Textures
  - Multiple Render Targets
  - Depth and Stencil Textures
- **🎯 Framebuffer Objects**: Comprehensive FBO support with MSAA
- **⚡ Transform Feedback simulations**
- **☁️ Point Cloud Rendering**: Efficient Houdini point cloud data handling and rendering
- **🌍 Scene Management**: Built-in Blender scene loading and management capabilities

## 📦 Installation

```bash
npm install bolt-gl
```

## 🚦 Quick Start

```javascript
import { Bolt, CameraPersp, DrawSet, Mesh, Program, Cube } from 'bolt-gl';
import { vec3 } from 'gl-matrix';

// Initialize Bolt
const bolt = Bolt.getInstance();

const canvas = document.getElementById('canvas');

bolt.init(canvas, {
    alpha: true,
    antialias: false,
    dpi: 1,
    powerPreference: "high-performance",
})

const canvas = bolt.getContext().canvas;
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

const camera = new CameraPersp( {
    aspect: canvas.width / canvas.height,
    fov: 45,
    far: 1000,
    position: vec3.fromValues( 0, 0, 5 ),
    target: vec3.fromValues( 0, 0, 0 ),
} );

bolt.setCamera( camera );
bolt.enableDepth();

window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    camera.updateProjection(canvas.width / canvas.height);
});

const cube = new DrawSet(
    new Mesh(new Cube()),
    new Program(`
        #version 300 es
        precision highp float;

        layout(location = 0) in vec3 aPosition;
        layout(location = 1) in vec3 aNormal;
        layout(location = 2) in vec2 aUv;

        out vec3 Normal;
        out vec2 Uv;

        uniform mat4 projection;
        uniform mat4 model;
        uniform mat4 view;
        uniform mat4 normal;

        void main() {
            Normal = aNormal;
            Uv = aUv;
            gl_Position = projection * view * model * vec4(aPosition, 1.0);
        }`, 
        `
        #version 300 es
        precision highp float;
        out vec4 FragColor;

        in vec3 Normal;
        
        in vec2 Uv;

        in vec3 Color;

        uniform float uTime;

        void main() {
            FragColor = vec4(Normal * 0.5 + 0.5, 1.0);
        }`)
            
    );

const render = () => {

    bolt.clear(1,1,1,1);
    bolt.setViewPort(0, 0, canvas.width, canvas.height);

    cube.transform.rotateY(0.01);
    cube.transform.rotateX(0.01);
    cube.transform.rotateZ(-0.01);
    bolt.draw(cube);

    requestAnimationFrame(render);
}

render();
```

## 🛠️ Advanced Features

### 🖼️ Framebuffer Objects (FBO)

```javascript
import { FBO } from 'bolt-gl';

const fbo = new FBO({
  width: 512,
  height: 512,
  depth: true,
  stencil: true
});
```

### 📦 3D Textures

```javascript
import { Texture3D } from 'bolt-gl';

const texture = new Texture3D({
  width: 256,
  height: 256,
  depth: 256
});
```

### ⚡ Transform Feedback

```javascript
const positionA =  new VBO(
    offset,
    DYNAMIC_DRAW
)

const positionB =  new VBO(
    offset,
    DYNAMIC_DRAW
)

const tf = new TransformFeedback({
    bolt,
    count
});

const tfProgram = new Program(simVertex, simFragment, {
    transformFeedbackVaryings: ['newPosition']
});

tf.bindVAOS([
    {
        attributeLocation: 0,
        requiresSwap: true,
        vbo1: positionA,
        vbo2: positionB,
        size: 3
    }
]);

tf.compute(tfProgram);
```

### ☁️ Houdini Point Cloud Loading

```javascript
const loader = new PointCloudLoader();
await loader.load('path/to/pointcloud.boltpc');
const points = loader.points;
```

###  Blender Scene Loader

```javascript
const loader = new BlenderSceneLoader();
await loader.load('/models');
const scene = loader;
```

### 🧱 GLTF Loader

```javascript
const loader = new GLTFLoader();
const gltfNode = await loader.load(url);
await loader.load('/models/scene.glb');
const scene = gltfNode.scene;
```

## 📚 Documentation

For detailed documentation and examples, visit our [documentation site](https://deepwiki.com/robsouthgate4/bolt-gl/1-introduction-to-bolt-gl).


## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Thanks to all contributors who have helped shape Bolt
- Inspired by modern WebGL practices and patterns

<!--[![NPM version][npm-image]][npm-url]
[![Actions Status][ci-image]][ci-url]
[![PR Welcome][npm-downloads-image]][npm-downloads-url]-->


## Experimental WebGPU renderer

`WebGPURenderer` follows `Bolt`: initialize, attach a camera, resize/set the
viewport, clear, and draw a scene. `WebGLRenderer` is a thin adapter around
`Bolt.getInstance()` and uses the existing `Mesh`, `Program` and `DrawSet`.

```ts
import { createRenderer, RenderGeometry, Cube, CameraPersp } from "bolt-gl";

const renderer = await createRenderer(canvas, { backend: "webgpu", dpi: 1 });
const cube = renderer.createDrawSet(new RenderGeometry(new Cube()));
const camera = new CameraPersp({ aspect: canvas.width / canvas.height });
renderer.setCamera(camera);

// In your animation loop:
cube.transform.rotateY(0.01);
renderer.clear(0.025, 0.035, 0.06, 1);
renderer.draw(cube);
// On teardown: renderer.dispose();
```

Switch `backend` to `"webgl"` to use Bolt. The factory's `createDrawSet` creates
native backend resources with a normal-colour shader and optional
`RenderMaterial` tint. It returns `DrawSet` for WebGL and `WebGPUDrawSet` for
WebGPU; both use existing `Node`, `Transform`, `CameraPersp` and `Cube` classes.
Use a fresh canvas when switching backends. The WebGL adapter retains Bolt's
single-context restriction; do not reinitialize Bolt separately while it is active.

For direct WebGPU usage, the resource structure mirrors Bolt's mesh/program pair:

```ts
const renderer = new WebGPURenderer(); // getInstance() is also available
await renderer.init(canvas, { dpi: 1 });
const mesh = new WebGPUMesh(renderer.getDevice(), new RenderGeometry(new Cube()));
const program = new WebGPUProgram(renderer.getDevice(), renderer.presentationFormat);
const cube = new WebGPUDrawSet(mesh, program);
renderer.setCamera(camera);
renderer.clear(0, 0, 0, 1);
renderer.draw(cube);
```

`WebGPUMesh` owns vertex/index buffers and `depthTest`/`depthWrite` settings.
`WebGPUProgram` owns WGSL and caches render pipelines for those settings,
`cullFace` (`BACK`, `FRONT`, `NONE`) and `transparent` alpha blending. Its default
shader uses `color` and `opacity`. Custom WGSL must follow the inputs, entry points
and uniform layout documented in `src/core/RendererShaders.ts` (MVP matrix followed
by RGBA tint, 80 bytes) when using its default constructor. Custom programs created
with `WebGPUProgram.create()` support named uniform blocks, `setUniform()` and
`setTexture()`, using the same Mesh → Program → DrawSet workflow. See
[named WebGPU programs and glTF geometry](docs/webgpu-programs.md).

`WebGPURenderer.draw` updates the camera and scene matrices, skips hidden
subtrees, sorts opaque and transparent lists with Bolt's depth convention, then
encodes each draw set's program, uniforms and mesh. It supports `autoSort`,
`forceDepthSort`, before/after draw callbacks and one-shot `onAfterDraw` callbacks.
`clear` submits an explicit colour/depth clear; successive `draw` calls preserve
both attachments, as in Bolt. Call `clear` at the start of each frame.

After resizing, call `resizeCanvasToDisplay()` (or `resizeCanvasToSize([w, h])`),
`setViewPort(0, 0, canvas.width, canvas.height)` and update the camera aspect.
Viewport offsets use Bolt's bottom-left convention. The WGSL vertex shader
converts Bolt camera depth from OpenGL's range to WebGPU's range.

The first slice supports indexed triangles, depth, culling and standard alpha
blending. Textures, arbitrary vertex layouts, stencil/scissor controls, custom
blend functions, MSAA, instancing, loaders and post processing remain unported.
WebGPU uses 32-bit indices; the shared factory rejects indices over 65535 on
WebGL because Bolt's existing Mesh uses 16-bit indices.

Factory-created resources are released by `dispose`. For directly constructed
WebGPU resources, call `cube.delete()`, `mesh.delete()` and `program.delete()` when
finished; meshes/programs may be shared. Disposing the WebGPU renderer destroys
its device. Device loss requires recreating the renderer and resources.

See [the spinning cube example](examples/spinning-cube/README.md) for the complete
animation and backend selector.

### WebGPU compute and image passes

The explicit-pass API adds `WebGPUBuffer`, `WebGPUTexture`, `WebGPUBindings`,
`WebGPUComputeProgram` and `WebGPUFullscreenPass`. Compute can populate a 3D
texture that rendering samples on the same device without CPU readback. This
extends compute/image workflows; the mesh-material limitations above still apply.

See [the API and class walkthrough](docs/webgpu-compute.md),
[the compute-volume example](examples/compute-volume/index.html) and
[the compute correctness checks](tests/compute.html). `createEncoder`,
`colorAttachment` and `submit` expose explicit pass sequencing without changing
the existing `draw(scene)` convenience API.
