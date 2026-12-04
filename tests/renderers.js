import {
  Bolt,
  CameraPersp,
  Cube,
  DrawSet,
  Node,
  RenderGeometry,
  WebGPUDrawSet,
  WebGPUMesh,
  WebGPUProgram,
  createRenderer,
  NONE,
} from "../build/esm/index.js";

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};
const results = [];

async function check(backend) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "width:128px;height:128px";
  document.body.append(canvas);
  const renderer = await createRenderer(canvas, { backend });
  let device;
  let draw;
  const gpuErrors = [];
  try {
    if (backend === "webgpu") {
      device = renderer.getDevice();
      device.addEventListener("uncapturederror", (event) =>
        gpuErrors.push(event.error.message)
      );
    } else {
      assert(
        renderer.bolt === Bolt.getInstance(),
        "WebGL must use Bolt's singleton"
      );
    }
    const geometry = new RenderGeometry(new Cube());
    draw = renderer.createDrawSet(geometry);
    assert(
      draw instanceof (backend === "webgpu" ? WebGPUDrawSet : DrawSet),
      "Factory must create native draw sets"
    );
    const camera = new CameraPersp({ position: [0, 0, 3], target: [0, 0, 0] });
    renderer.setCamera(camera);
    assert(renderer.camera === camera, "Camera attachment");
    renderer.dpi = 2;
    renderer.resizeCanvasToSize([128, 96]);
    assert(canvas.width === 256 && canvas.height === 192, "DPI sizing");
    renderer.setViewPort(16, 8, 128, 96);
    assert(
      renderer.viewport.offsetX === 16 && renderer.viewport.offsetY === 8,
      "Viewport offsets"
    );
    renderer.resizeCanvasToDisplay();
    renderer.setViewPort(0, 0, canvas.width, canvas.height);
    camera.updateProjection(canvas.width / canvas.height);

    const order = [];
    renderer.onAfterDraw(() => order.push("queued"));
    renderer.clear(0, 0, 0, 1);
    renderer.draw(
      draw,
      () => order.push("before"),
      () => order.push("after")
    );
    renderer.draw(draw);
    assert(
      order.join(",") === "before,after,queued",
      "Callbacks must run in order and queued callback only once"
    );

    if (device) {
      const parent = new Node();
      parent.transform.positionX = 0.5;
      draw.setParent(parent);
      let calls = 0;
      const encode = draw.encode.bind(draw);
      draw.encode = (...args) => {
        calls++;
        return encode(...args);
      };
      renderer.clear(0, 0, 0, 1);
      renderer.draw(parent);
      assert(
        Math.abs(draw.modelMatrix[12] - 0.5) < 0.001,
        "Parent matrix must reach the draw set"
      );
      parent.draw = false;
      renderer.draw(parent);
      assert(calls === 1, "Hidden subtree must not encode draws");
      parent.draw = true;

      const second = new WebGPUDrawSet(draw.mesh, draw.program);
      second.setParent(parent);
      second.transform.positionZ = -1;
      const sorted = [];
      draw.encode = (...args) => {
        sorted.push("near");
        return encode(...args);
      };
      const encodeSecond = second.encode.bind(second);
      second.encode = (...args) => {
        sorted.push("far");
        return encodeSecond(...args);
      };
      renderer.clear(0, 0, 0, 1);
      renderer.draw(parent);
      assert(
        sorted.join(",") === "far,near",
        "Depth sort must follow Bolt's convention"
      );
      assert(
        second.cameraDepth > draw.cameraDepth,
        "Independent draw-set matrices"
      );
      renderer.autoSort = false;
      sorted.length = 0;
      renderer.draw(parent);
      assert(
        sorted.join(",") === "near,far",
        "Disabling sort preserves traversal order"
      );
      // Pipeline variants must remain compatible with draw-set bind groups.
      draw.mesh.depthTest = false;
      draw.mesh.depthWrite = false;
      draw.program.cullFace = NONE;
      draw.program.transparent = true;
      draw.program.opacity = 0.5;
      renderer.draw(parent);
      await device.queue.onSubmittedWorkDone();
      second.delete();
      // Direct construction uses the same resources as the factory path.
      const mesh = new WebGPUMesh(device, geometry);
      const program = new WebGPUProgram(device, renderer.presentationFormat);
      const direct = new WebGPUDrawSet(mesh, program);
      renderer.draw(direct);
      await device.queue.onSubmittedWorkDone();
      direct.delete();
      mesh.delete();
      program.delete();
      await new Promise((resolve) => setTimeout(resolve, 50));
      assert(gpuErrors.length === 0, gpuErrors.join("\n"));
    } else {
      assert(
        renderer.getContext().getError() === 0,
        "WebGL must report no errors"
      );
    }
    renderer.dispose();
    let rejected = false;
    try {
      renderer.draw(draw);
    } catch {
      rejected = true;
    }
    assert(rejected, "Disposed renderers must reject draws");
    results.push(`${backend}: passed`);
  } finally {
    renderer.dispose();
    canvas.remove();
  }
}

try {
  await check("webgl");
  await check("webgpu");
  document.querySelector("#result").textContent = results.join("\n");
  document.body.dataset.result = "passed";
} catch (error) {
  document.querySelector("#result").textContent = `${results.join(
    "\n"
  )}\nFAILED: ${error.stack}`;
  document.body.dataset.result = "failed";
}
