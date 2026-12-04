import { cropOverscan, type CropRect } from '../../../../core/src/frame-crop';

type Point = { x: number; y: number };
type Size = { width: number; height: number };

export type CropPreviewAnchor = { source: Point; view: Point };

export function cropCenter({ x, y, width, height }: CropRect): Point {
  return { x: x + width / 2, y: y + height / 2 };
}

// Rotate in pixel space, since a normalized unit has different lengths on each axis.
function rotateBetween(
  point: Point,
  from: Point,
  to: Point,
  angle: number,
  { width, height }: Size,
): Point {
  const x = (point.x - from.x) * width;
  const y = (point.y - from.y) * height;
  const radians = (angle * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return {
    x: to.x + (x * cosine - y * sine) / width,
    y: to.y + (x * sine + y * cosine) / height,
  };
}

export function previewCrop(
  rect: CropRect,
  imageAngle: number,
  dimensions: Size,
  anchor?: CropPreviewAnchor,
) {
  const sourceCenter = cropCenter(rect);
  const imageAnchor = anchor ?? { source: sourceCenter, view: sourceCenter };
  const viewCenter = rotateBetween(
    sourceCenter,
    imageAnchor.source,
    imageAnchor.view,
    imageAngle,
    dimensions,
  );
  return {
    anchor: imageAnchor,
    sourceCenter,
    viewCenter,
    rect: {
      ...rect,
      x: viewCenter.x - rect.width / 2,
      y: viewCenter.y - rect.height / 2,
    },
  };
}

export function cropFromPreview(
  rect: CropRect,
  imageAngle: number,
  dimensions: Size,
  anchor: CropPreviewAnchor,
): CropRect {
  const center = rotateBetween(
    cropCenter(rect),
    anchor.view,
    anchor.source,
    -imageAngle,
    dimensions,
  );
  const left = center.x - rect.width / 2;
  const top = center.y - rect.height / 2;
  return {
    ...rect,
    x: Math.max(-cropOverscan, Math.min(1 + cropOverscan - rect.width, left)),
    y: Math.max(-cropOverscan, Math.min(1 + cropOverscan - rect.height, top)),
  };
}
