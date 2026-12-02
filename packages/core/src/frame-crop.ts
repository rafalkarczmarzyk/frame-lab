export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FrameCrop {
  rect: CropRect;
  angle: number;
}

export const cropOverscan = 0.25;

export const fullCrop: CropRect = { x: 0, y: 0, width: 1, height: 1 };

export function mapCrop(
  rect: CropRect,
  transform: (point: { x: number; y: number }) => { x: number; y: number },
): CropRect {
  const a = transform(rect);
  const b = transform({ x: rect.x + rect.width, y: rect.y + rect.height });
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}
