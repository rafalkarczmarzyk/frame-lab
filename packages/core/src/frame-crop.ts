import {
  orientPoint,
  orientedSize,
  type PhotoOrientation,
} from './photo-orientation';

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

export function orientedCropGeometry(
  source: { width: number; height: number },
  orientation: PhotoOrientation,
  crop: FrameCrop = { rect: fullCrop, angle: 0 },
) {
  const size = orientedSize(source, orientation);
  const rect = mapCrop(crop.rect, (point) => orientPoint(point, orientation));
  const width = rect.width * size.width;
  const height = rect.height * size.height;
  const left = rect.x * size.width;
  const top = rect.y * size.height;
  return {
    size,
    width,
    height,
    left,
    top,
    centerX: left + width / 2,
    centerY: top + height / 2,
    angle: crop.angle * (orientation.mirrored ? -1 : 1),
  };
}
