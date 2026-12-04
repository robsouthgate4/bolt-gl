import RenderGeometry from "../../../core/RenderGeometry";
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
    private nodes;
    private skins;
    private roots;
    private activeClip?;
    static load(url: string): Promise<AnimatedGeometry>;
    private constructor();
    update(seconds: number, name?: string, loop?: boolean): this;
}
