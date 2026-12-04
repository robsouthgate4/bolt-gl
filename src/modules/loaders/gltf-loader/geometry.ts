import { mat4, mat3, vec3 } from "gl-matrix";
import RenderGeometry from "../../../core/RenderGeometry";

export async function loadGLTFGeometry(url: string): Promise<RenderGeometry> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`glTF request failed: ${response.status}.`);
  const json = await response.json();
  if (json.asset?.version !== "2.0" || json.extensionsRequired?.length || json.skins?.length)
    throw new Error("Geometry loading supports uncompressed static glTF 2.0 scenes without required extensions.");
  const base = new URL(url, location.href);
  const buffers = await Promise.all(json.buffers.map(async (buffer: { uri: string }) => {
    const result = await fetch(new URL(buffer.uri, base).href);
    if (!result.ok) throw new Error(`glTF buffer request failed: ${result.status}.`);
    return result.arrayBuffer();
  }));
  const read = (index: number, components: number) => {
    const accessor = json.accessors[index];
    if (!accessor || accessor.sparse || accessor.normalized) throw new Error("Unsupported glTF accessor.");
    const widths: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
    const bytes: Record<number, number> = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
    const width = bytes[accessor.componentType];
    if (widths[accessor.type] !== components || !width) throw new Error("Invalid glTF accessor type.");
    const view = json.bufferViews[accessor.bufferView];
    const stride = view.byteStride || components * width;
    const offset = accessor.byteOffset || 0;
    if (offset + Math.max(0, accessor.count - 1) * stride + components * width > view.byteLength)
      throw new Error("glTF accessor exceeds its buffer view.");
    const data = new DataView(buffers[view.buffer], view.byteOffset || 0, view.byteLength);
    const values = new Float64Array(accessor.count * components);
    for (let element = 0; element < accessor.count; element++) for (let component = 0; component < components; component++) {
      const position = offset + element * stride + component * width;
      values[element * components + component] = accessor.componentType === 5126 ? data.getFloat32(position, true)
        : accessor.componentType === 5125 ? data.getUint32(position, true) : accessor.componentType === 5123 ? data.getUint16(position, true) : data.getUint8(position);
    }
    return values;
  };
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  const visiting = new Set<number>();
  const visit = (index: number, parent: mat4) => {
    if (visiting.has(index)) throw new Error("Cyclic glTF hierarchy.");
    visiting.add(index);
    const node = json.nodes[index];
    if (node.weights) throw new Error("Morph targets are not supported by static geometry loading.");
    const local = node.matrix ? mat4.clone(node.matrix) : mat4.fromRotationTranslationScale(mat4.create(), node.rotation || [0, 0, 0, 1], node.translation || [0, 0, 0], node.scale || [1, 1, 1]);
    const world = mat4.multiply(mat4.create(), parent, local);
    const normalMatrix = mat3.normalFromMat4(mat3.create(), world);
    if (!normalMatrix) throw new Error("Singular glTF node transform.");
    if (node.mesh !== undefined) for (const primitive of json.meshes[node.mesh].primitives) {
      if ((primitive.mode ?? 4) !== 4 || primitive.targets || primitive.attributes.NORMAL === undefined)
        throw new Error("Static geometry requires triangle primitives with normals and no morph targets.");
      const sourcePositions = read(primitive.attributes.POSITION, 3);
      const sourceNormals = read(primitive.attributes.NORMAL, 3);
      if (sourcePositions.length !== sourceNormals.length) throw new Error("Mismatched glTF normals.");
      const vertexOffset = positions.length / 3;
      for (let offset = 0; offset < sourcePositions.length; offset += 3) {
        const position = vec3.transformMat4(vec3.create(), sourcePositions.subarray(offset, offset + 3) as unknown as vec3, world);
        const normal = vec3.transformMat3(vec3.create(), sourceNormals.subarray(offset, offset + 3) as unknown as vec3, normalMatrix);
        vec3.normalize(normal, normal);
        positions.push(...position);
        normals.push(...normal);
      }
      const sourceIndices = primitive.indices === undefined ? Array.from({ length: sourcePositions.length / 3 }, (_, vertex) => vertex) : read(primitive.indices, 1);
      for (const vertex of sourceIndices) {
        if (!Number.isInteger(vertex) || vertex < 0 || vertex >= sourcePositions.length / 3) throw new Error("glTF index is out of bounds.");
        indices.push(vertexOffset + vertex);
      }
    }
    for (const child of node.children || []) visit(child, world);
    visiting.delete(index);
  };
  const scene = json.scenes[json.scene ?? 0];
  if (!scene) throw new Error("glTF scene is missing.");
  for (const root of scene.nodes || []) visit(root, mat4.create());
  return new RenderGeometry({ positions, normals, indices });
}
