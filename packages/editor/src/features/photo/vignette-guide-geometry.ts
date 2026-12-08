import {
  vignetteGeometry,
  vignetteRange,
  type VignetteCorrection,
} from '../../../../core/src/vignette';

export type VignetteControl = 'startRadius' | 'fullStrengthRadius' | 'amount';

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export type Size = { width: number; height: number };
export type CropTransform = {
  x: number;
  y: number;
  rotation: number;
  offsetX: number;
  offsetY: number;
};

export function projectVignetteGuides(
  correction: VignetteCorrection,
  scan: Size,
  image: Size,
  viewport: Size,
  view: { x: number; y: number; scale: number },
  crop?: CropTransform,
) {
  const { bounds, startRadius, fullStrengthRadius } = correction;
  const { centerX, centerY, cornerRadius } = vignetteGeometry(
    bounds,
    scan.width,
    scan.height,
  );
  const radians = ((crop?.rotation ?? 0) * Math.PI) / 180;
  const dx = centerX - (crop?.offsetX ?? 0);
  const dy = centerY - (crop?.offsetY ?? 0);
  const x =
    view.x +
    view.scale *
      ((crop?.x ?? 0) + dx * Math.cos(radians) - dy * Math.sin(radians));
  const y =
    view.y +
    view.scale *
      ((crop?.y ?? 0) + dx * Math.sin(radians) + dy * Math.cos(radians));
  const halfWidth = (bounds.rect.width * scan.width * view.scale) / 2;
  const halfHeight = (bounds.rect.height * scan.height * view.scale) / 2;
  const radius = (cornerRadius * view.scale) / 100;
  const angle = bounds.angle + (crop?.rotation ?? 0);
  const diagonalX = halfWidth * 1.4;
  const diagonalY = halfHeight * 1.4;
  const angleRadians = (angle * Math.PI) / 180;
  const diagonal = {
    x:
      (halfWidth * Math.cos(angleRadians) -
        halfHeight * Math.sin(angleRadians)) /
      (100 * radius),
    y:
      (halfWidth * Math.sin(angleRadians) +
        halfHeight * Math.cos(angleRadians)) /
      (100 * radius),
  };
  const diagonalPoint = (percent: number) => ({
    x: diagonal.x * radius * percent,
    y: diagonal.y * radius * percent,
  });
  const start = diagonalPoint(startRadius);
  const end = diagonalPoint(fullStrengthRadius);
  const visibleLeft = Math.max(0, view.x);
  const visibleRight = Math.min(
    viewport.width,
    view.x + image.width * view.scale,
  );
  const visibleBottom = Math.min(
    viewport.height,
    view.y + image.height * view.scale,
  );
  const { min, max } = vignetteRange.amount;
  const amountPoint = (value: number) =>
    diagonalPoint(
      startRadius +
        ((fullStrengthRadius - startRadius) * (value - min)) / (max - min),
    );
  const neutral = amountPoint(0);
  const thumb = amountPoint(correction.amount);
  return {
    x,
    y,
    halfWidth,
    halfHeight,
    radius,
    angle,
    diagonalX,
    diagonalY,
    diagonal,
    start,
    end,
    visibleLeft,
    visibleRight,
    visibleBottom,
    neutral,
    thumb,
  };
}

export function vignetteGuideValue(
  field: VignetteControl,
  point: { x: number; y: number },
  offset: number,
  radius: number,
  diagonal: { x: number; y: number },
  { startRadius, fullStrengthRadius }: VignetteCorrection,
) {
  if (field === 'amount') {
    const along = (point.x * diagonal.x + point.y * diagonal.y) / radius;
    const fraction = clamp(
      (along - startRadius) / (fullStrengthRadius - startRadius),
      0,
      1,
    );
    const { min, max, step } = vignetteRange.amount;
    const value = min + fraction * (max - min);
    return Number((Math.round(value / step) * step).toFixed(2));
  }
  return Math.round(Math.hypot(point.x, point.y) / radius + offset);
}
