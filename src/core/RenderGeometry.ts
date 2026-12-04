/** Immutable CPU geometry shared by either backend. */
export default class RenderGeometry {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly indices: Uint32Array;

  constructor(data: {
    positions: ArrayLike<number>;
    normals: ArrayLike<number>;
    indices: ArrayLike<number>;
  }) {
    this.positions = new Float32Array(data.positions);
    this.normals = new Float32Array(data.normals);
    this.indices = new Uint32Array(data.indices);
    if (
      !this.positions.length ||
      this.positions.length % 3 ||
      this.normals.length !== this.positions.length ||
      !this.indices.length ||
      this.indices.length % 3
    ) {
      throw new Error(
        "Geometry requires positions, matching normals and triangle indices."
      );
    }
    for (let i = 0; i < data.indices.length; i++) {
      const index = data.indices[i];
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= this.positions.length / 3
      )
        throw new Error("Geometry index out of range.");
    }
  }
}
