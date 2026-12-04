/** Immutable CPU geometry shared by either backend. */
export default class RenderGeometry {
    readonly positions: Float32Array;
    readonly normals: Float32Array;
    readonly indices: Uint32Array;
    constructor(data: {
        positions: ArrayLike<number>;
        normals: ArrayLike<number>;
        indices: ArrayLike<number>;
    });
}
