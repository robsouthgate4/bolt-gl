/** Opaque material using object-space normals as face colours. */
export default class RenderMaterial {
  constructor(public color: [number, number, number] = [1, 1, 1]) {}
}
