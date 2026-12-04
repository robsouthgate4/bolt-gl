import {
  CameraPersp,
  Cube,
  RenderGeometry,
  RenderMaterial,
  createRenderer,
} from "../../build/esm/index.js";

const canvas = document.querySelector("canvas");
const status = document.querySelector("#status");
const backend =
  new URLSearchParams(location.search).get("backend") === "webgl"
    ? "webgl"
    : "webgpu";
let renderer;
let frame;
let observer;
try {
  renderer = await createRenderer(canvas, {
    backend,
    dpi: devicePixelRatio,
  });
  const cube = renderer.createDrawSet(
    new RenderGeometry(new Cube()),
    new RenderMaterial()
  );
  const camera = new CameraPersp({
    position: [0, 0, 3],
    target: [0, 0, 0],
    near: 0.1,
    far: 100,
  });
  renderer.setCamera(camera);
  const resize = () => {
    renderer.dpi = devicePixelRatio;
    renderer.resizeCanvasToDisplay();
    renderer.setViewPort(0, 0, canvas.width, canvas.height);
    camera.updateProjection(canvas.width / canvas.height);
  };
  resize();
  observer = new ResizeObserver(resize);
  observer.observe(canvas);
  status.textContent = `Rendering with ${
    backend === "webgpu" ? "WebGPU" : "WebGL2"
  }`;
  let previous;
  const animate = (time) => {
    const delta =
      previous === undefined ? 0 : Math.min((time - previous) / 1000, 0.1);
    previous = time;
    cube.transform.rotateX(delta * 0.5);
    cube.transform.rotateY(delta * 0.8);
    try {
      renderer.clear(0.025, 0.035, 0.06, 1);
      renderer.draw(cube);
      frame = requestAnimationFrame(animate);
    } catch (error) {
      status.textContent = error.message;
      observer.disconnect();
      renderer.dispose();
    }
  };
  frame = requestAnimationFrame(animate);
} catch (error) {
  status.textContent = error.message;
  renderer?.dispose();
}
window.addEventListener("pagehide", () => {
  cancelAnimationFrame(frame);
  observer?.disconnect();
  renderer?.dispose();
});
