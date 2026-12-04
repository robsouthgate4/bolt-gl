export function drawingBufferSize(
  width: number,
  height: number,
  ratio = 1,
  limit = 8192
): [number, number] {
  if (
    ![width, height, ratio].every(Number.isFinite) ||
    width < 0 ||
    height < 0 ||
    ratio <= 0
  )
    throw new Error("Invalid canvas size or pixel ratio.");
  return [
    Math.max(1, Math.min(limit, Math.floor(width * ratio))),
    Math.max(1, Math.min(limit, Math.floor(height * ratio))),
  ];
}
