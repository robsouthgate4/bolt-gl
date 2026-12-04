import { mat4, quat, vec3 } from "gl-matrix";
import RenderGeometry from "../../../core/RenderGeometry";

// CPU animation data stays independent of either rendering backend.
export default class AnimatedGeometry {
  readonly geometry: RenderGeometry;
  readonly coordinates: Float32Array;
  readonly joints: Float32Array;
  readonly weights: Float32Array;
  readonly matrices: Float32Array;
  readonly clips: {
    name: string;
    start: number;
    duration: number;
    channels: any[];
  }[];
  private nodes: any[];
  private skins: any[];
  private roots: number[];
  private activeClip?: string;

  static async load(url: string) {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`glTF request failed: ${response.status}.`);
    }

    const json = await response.json();

    if (json.asset?.version !== "2.0" || json.extensionsRequired?.length) {
      throw new Error("Animated geometry requires uncompressed glTF 2.0.");
    }

    const base = new URL(url, location.href);
    const buffers = await Promise.all(
      json.buffers.map(async (buffer: any) => {
        const result = await fetch(new URL(buffer.uri, base).href);

        if (!result.ok) {
          throw new Error(`glTF buffer request failed: ${result.status}.`);
        }
        return result.arrayBuffer();
      })
    );

    return new AnimatedGeometry(json, buffers);
  }

  private constructor(json: any, buffers: ArrayBuffer[]) {
    const read = (index: number, components: number) => {
      const accessor = json.accessors[index];
      const widths: Record<string, number> = {
        SCALAR: 1,
        VEC2: 2,
        VEC3: 3,
        VEC4: 4,
        MAT4: 16,
      };
      const bytes: Record<number, number> = {
        5121: 1,
        5123: 2,
        5125: 4,
        5126: 4,
      };
      const width = bytes[accessor?.componentType];

      if (!width || widths[accessor.type] !== components || accessor.sparse) {
        throw new Error("Unsupported animated glTF accessor.");
      }

      const view = json.bufferViews[accessor.bufferView];
      const stride = view.byteStride || components * width;
      const offset = accessor.byteOffset || 0;

      if (
        offset + Math.max(0, accessor.count - 1) * stride + components * width >
        view.byteLength
      ) {
        throw new Error("glTF accessor exceeds its buffer view.");
      }

      const data = new DataView(
        buffers[view.buffer],
        view.byteOffset || 0,
        view.byteLength
      );
      const values = new Float32Array(accessor.count * components);

      for (let element = 0; element < accessor.count; element++) {
        for (let component = 0; component < components; component++) {
          const position = offset + element * stride + component * width;
          let value =
            accessor.componentType === 5126
              ? data.getFloat32(position, true)
              : width === 4
              ? data.getUint32(position, true)
              : width === 2
              ? data.getUint16(position, true)
              : data.getUint8(position);

          if (accessor.normalized) {
            value /= width === 1 ? 255 : 65535;
          }
          values[element * components + component] = value;
        }
      }

      return values;
    };

    this.nodes = json.nodes.map((node: any) => ({
      ...node,
      translation: vec3.clone(node.translation || [0, 0, 0]),
      rotation: quat.clone(node.rotation || [0, 0, 0, 1]),
      scale: vec3.clone(node.scale || [1, 1, 1]),
      restTranslation: vec3.clone(node.translation || [0, 0, 0]),
      restRotation: quat.clone(node.rotation || [0, 0, 0, 1]),
      restScale: vec3.clone(node.scale || [1, 1, 1]),
      local: mat4.create(),
      world: mat4.create(),
    }));
    this.roots = json.scenes[json.scene || 0].nodes;

    let jointCount = 0;
    this.skins = (json.skins || []).map((skin: any) => {
      const result = {
        ...skin,
        offset: jointCount,
        inverse:
          skin.inverseBindMatrices === undefined
            ? null
            : read(skin.inverseBindMatrices, 16),
      };
      jointCount += skin.joints.length;
      return result;
    });

    const positions: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];
    const coordinates: number[] = [];
    const joints: number[] = [];
    const weights: number[] = [];
    const visit = (index: number, visiting: Set<number>) => {
      if (visiting.has(index)) {
        throw new Error("Cyclic glTF hierarchy.");
      }
      visiting.add(index);
      const node = this.nodes[index];

      if (node.mesh !== undefined) {
        const skin = this.skins[node.skin];

        if (!skin) {
          throw new Error(
            "Animated geometry currently requires skinned meshes."
          );
        }

        for (const primitive of json.meshes[node.mesh].primitives) {
          if ((primitive.mode ?? 4) !== 4 || primitive.targets) {
            throw new Error(
              "Animated geometry requires triangles without morph targets."
            );
          }

          const sourcePositions = read(primitive.attributes.POSITION, 3);
          const sourceNormals = read(primitive.attributes.NORMAL, 3);
          const sourceUV = read(primitive.attributes.TEXCOORD_0, 2);
          const sourceJoints = read(primitive.attributes.JOINTS_0, 4);
          const sourceWeights = read(primitive.attributes.WEIGHTS_0, 4);
          const count = sourcePositions.length / 3;
          const vertexOffset = positions.length / 3;

          if (
            sourceNormals.length !== count * 3 ||
            sourceUV.length !== count * 2 ||
            sourceJoints.length !== count * 4 ||
            sourceWeights.length !== count * 4
          ) {
            throw new Error("Mismatched animated glTF attributes.");
          }

          for (const value of sourcePositions) {
            positions.push(value);
          }
          for (const value of sourceNormals) {
            normals.push(value);
          }
          for (const value of sourceUV) {
            coordinates.push(value);
          }
          for (const value of sourceJoints) {
            if (
              !Number.isInteger(value) ||
              value < 0 ||
              value >= skin.joints.length
            ) {
              throw new Error("glTF joint index is out of bounds.");
            }
            joints.push(value + skin.offset);
          }

          for (let vertex = 0; vertex < count; vertex++) {
            const offset = vertex * 4;
            const total =
              sourceWeights[offset] +
              sourceWeights[offset + 1] +
              sourceWeights[offset + 2] +
              sourceWeights[offset + 3];

            if (total <= 0) {
              throw new Error("A skinned vertex has no joint weights.");
            }
            for (let component = 0; component < 4; component++) {
              weights.push(sourceWeights[offset + component] / total);
            }
          }

          const sourceIndices =
            primitive.indices === undefined
              ? Array.from({ length: count }, (_, vertex) => vertex)
              : read(primitive.indices, 1);

          for (const value of sourceIndices) {
            if (!Number.isInteger(value) || value < 0 || value >= count) {
              throw new Error("glTF index is out of bounds.");
            }
            indices.push(vertexOffset + value);
          }
        }
      }

      for (const child of node.children || []) {
        visit(child, visiting);
      }
      visiting.delete(index);
    };

    for (const root of this.roots) {
      visit(root, new Set());
    }
    this.geometry = new RenderGeometry({
      positions,
      normals,
      indices,
    });
    this.coordinates = new Float32Array(coordinates);
    this.joints = new Float32Array(joints);
    this.weights = new Float32Array(weights);
    this.matrices = new Float32Array(jointCount * 16);

    this.clips = (json.animations || []).map(
      (animation: any, index: number) => {
        const channels = animation.channels.map((channel: any) => {
          const sampler = animation.samplers[channel.sampler];
          const path = channel.target.path;
          const interpolation = sampler.interpolation || "LINEAR";

          if (
            !["translation", "rotation", "scale"].includes(path) ||
            !["LINEAR", "STEP"].includes(interpolation)
          ) {
            throw new Error(
              "Animated geometry supports LINEAR and STEP TRS channels."
            );
          }

          const times = read(sampler.input, 1);
          const size = path === "rotation" ? 4 : 3;
          const values = read(sampler.output, size);

          if (!times.length || values.length !== times.length * size) {
            throw new Error("Invalid animation samples.");
          }

          return {
            node: channel.target.node,
            path,
            interpolation,
            times,
            values,
            size,
          };
        });
        const start = Math.min(
          ...channels.map((channel: any) => channel.times[0])
        );
        const end = Math.max(
          ...channels.map(
            (channel: any) => channel.times[channel.times.length - 1]
          )
        );

        return {
          name: animation.name || `Animation ${index}`,
          start,
          duration: end - start,
          channels,
        };
      }
    );

    this.update(0);
  }

  update(seconds: number, name = this.clips[0]?.name, loop = true) {
    const clip = this.clips.find((candidate) => candidate.name === name);

    if (name && !clip) {
      throw new Error(`Animation not found: ${name}.`);
    }

    if (clip) {
      if (this.activeClip !== clip.name) {
        // Tracks omitted by the next clip must return to their original node transform.
        for (const node of this.nodes) {
          vec3.copy(node.translation, node.restTranslation);
          quat.copy(node.rotation, node.restRotation);
          vec3.copy(node.scale, node.restScale);
        }

        this.activeClip = clip.name;
      }

      const time =
        clip.start +
        (clip.duration > 0
          ? loop
            ? ((seconds % clip.duration) + clip.duration) % clip.duration
            : Math.max(0, Math.min(clip.duration, seconds))
          : 0);

      for (const channel of clip.channels) {
        const { times, values, size, path } = channel;
        let lower = time >= times[times.length - 1] ? times.length - 1 : 0;
        let upper = times.length - 1;

        while (upper - lower > 1) {
          const middle = (lower + upper) >> 1;

          if (times[middle] <= time) {
            lower = middle;
          } else {
            upper = middle;
          }
        }

        const blend =
          channel.interpolation === "STEP" || times[upper] === times[lower]
            ? 0
            : Math.max(
                0,
                Math.min(
                  1,
                  (time - times[lower]) / (times[upper] - times[lower])
                )
              );
        const first = values.subarray(lower * size, (lower + 1) * size);
        const second = values.subarray(upper * size, (upper + 1) * size);
        const target = this.nodes[channel.node][path];

        // Quaternion interpolation avoids the shrinking and twisting of linear rotations.
        if (path === "rotation") {
          quat.slerp(target, first as quat, second as quat, blend);
        } else {
          vec3.lerp(target, first as vec3, second as vec3, blend);
        }
      }
    }

    const visit = (index: number, parent: mat4) => {
      const node = this.nodes[index];

      if (node.matrix) {
        mat4.copy(node.local, node.matrix);
      } else {
        mat4.fromRotationTranslationScale(
          node.local,
          node.rotation,
          node.translation,
          node.scale
        );
      }

      mat4.multiply(node.world, parent, node.local);

      for (const child of node.children || []) {
        visit(child, node.world);
      }
    };

    const identity = mat4.create();

    for (const root of this.roots) {
      visit(root, identity);
    }

    for (const skin of this.skins) {
      // Palette entries are joint-world * inverse-bind; mesh transforms are not applied twice.
      for (let joint = 0; joint < skin.joints.length; joint++) {
        const inverse = skin.inverse
          ? skin.inverse.subarray(joint * 16, (joint + 1) * 16)
          : identity;
        const target = this.matrices.subarray(
          (skin.offset + joint) * 16,
          (skin.offset + joint + 1) * 16
        );
        mat4.multiply(
          target as mat4,
          this.nodes[skin.joints[joint]].world,
          inverse
        );
      }
    }

    return this;
  }
}
