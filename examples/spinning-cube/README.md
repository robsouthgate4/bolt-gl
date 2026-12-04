# Spinning cube

From the repository root:

```sh
npm install
npm run build:js
python3 -m http.server 8080
```

Open http://localhost:8080/examples/spinning-cube/ for WebGPU, or append
`?backend=webgl` for WebGL2. The links reload the page because a canvas cannot
switch context types. WebGPU requires a supported browser and HTTPS or localhost.
Initialization and device-loss errors appear above the canvas.

Both backends use the same geometry, camera and transform code. The example
calls `setCamera`, `resizeCanvasToDisplay`, `setViewPort`, `clear` and `draw`, as
in Bolt. `createDrawSet` returns the backend's mesh/program pair: the original
`DrawSet` for WebGL or `WebGPUDrawSet` for WebGPU. Rotation is time-based and
resources are disposed on exit.

With the same server running, open `/tests/renderers.html` for browser checks of
native draw-set creation, Bolt delegation, DPI sizing, callbacks, WebGPU parent
matrices, visibility, sorting, pipeline state changes and disposal. Both backends
must report `passed`; WebGPU support is required for the full check.
