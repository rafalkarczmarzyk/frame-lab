import type { CropRect } from '../../../../core/src/frame-crop';

type Point = { x: number; y: number };

export const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
export type Handle = (typeof handles)[number];
export const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

export function resizeCrop({
  rect: r,
  mode,
  point,
  origin,
  delta,
  startDelta,
  angle,
  width,
  height,
  overscan,
  ratio,
  lockRatio,
  fixedFrame,
}: {
  rect: CropRect;
  mode: Handle | 'draw';
  point: Point;
  origin: Point;
  delta: Point;
  startDelta: Point;
  angle: number;
  width: number;
  height: number;
  overscan: number;
  ratio?: number;
  lockRatio: boolean;
  fixedFrame: boolean;
}) {
  const minEdge = -overscan;
  const maxEdge = 1 + overscan;
  const horizontal = mode === 'draw' || /[ew]/u.test(mode);
  const vertical = mode === 'draw' || /[ns]/u.test(mode);
  const sx =
    mode === 'draw'
      ? Math.sign(point.x - origin.x) || 1
      : mode.includes('w')
        ? -1
        : 1;
  const sy =
    mode === 'draw'
      ? Math.sign(point.y - origin.y) || 1
      : mode.includes('n')
        ? -1
        : 1;
  const ax =
    mode === 'draw'
      ? origin.x
      : horizontal
        ? r.x + (sx < 0 ? r.width : 0)
        : r.x + r.width / 2;
  const ay =
    mode === 'draw'
      ? origin.y
      : vertical
        ? r.y + (sy < 0 ? r.height : 0)
        : r.y + r.height / 2;
  const maxW = horizontal
    ? sx < 0
      ? ax - minEdge
      : maxEdge - ax
    : 2 * Math.min(ax - minEdge, maxEdge - ax);
  const maxH = vertical
    ? sy < 0
      ? ay - minEdge
      : maxEdge - ay
    : 2 * Math.min(ay - minEdge, maxEdge - ay);
  let w = horizontal
    ? clamp(
        mode === 'draw'
          ? sx * (point.x - ax)
          : r.width + sx * (delta.x - startDelta.x),
        0,
        maxW,
      )
    : r.width;
  let h = vertical
    ? clamp(
        mode === 'draw'
          ? sy * (point.y - ay)
          : r.height + sy * (delta.y - startDelta.y),
        0,
        maxH,
      )
    : r.height;
  const normalizedRatio = ratio
    ? (ratio * height) / width
    : lockRatio
      ? r.width / r.height
      : undefined;
  if (normalizedRatio) {
    w = Math.min(
      maxW,
      maxH * normalizedRatio,
      horizontal
        ? vertical
          ? Math.max(w, h * normalizedRatio)
          : w
        : h * normalizedRatio,
    );
    h = w / normalizedRatio;
  }
  if (w * width < 4 || h * height < 4) return;
  let nextX = ax - (horizontal ? (sx < 0 ? w : 0) : w / 2);
  let nextY = ay - (vertical ? (sy < 0 ? h : 0) : h / 2);
  if (!fixedFrame && mode !== 'draw' && angle !== 0) {
    // Keep the opposite handle anchored as the rotated frame center moves.
    const radians = (angle * Math.PI) / 180;
    const dx = (nextX + w / 2 - r.x - r.width / 2) * width;
    const dy = (nextY + h / 2 - r.y - r.height / 2) * height;
    const movedX = dx * Math.cos(radians) - dy * Math.sin(radians);
    const movedY = dx * Math.sin(radians) + dy * Math.cos(radians);
    nextX = clamp(nextX + (movedX - dx) / width, minEdge, maxEdge - w);
    nextY = clamp(nextY + (movedY - dy) / height, minEdge, maxEdge - h);
  }
  return { x: nextX, y: nextY, width: w, height: h };
}
