import {
  unorientPoint,
  type PhotoOrientation,
} from '../../../../core/src/photo-orientation';
import type { Size, View } from './navigator-geometry';

type Point = { x: number; y: number };

export function photoSamplePoint({
  local,
  view,
  viewport,
  output,
  scan,
  crop,
  orientation,
  revealFilmEdge,
  canMapSource,
}: {
  local: Point;
  view: View;
  viewport: Size;
  output: Size;
  scan: Size;
  crop?: { angle: number; centerX: number; centerY: number };
  orientation: PhotoOrientation;
  revealFilmEdge: boolean;
  canMapSource: boolean;
}) {
  const u = (local.x - view.x) / (output.width * view.scale);
  const v = (local.y - view.y) / (output.height * view.scale);
  if (
    local.x < 0 ||
    local.y < 0 ||
    local.x >= viewport.width ||
    local.y >= viewport.height ||
    (!revealFilmEdge && (u < 0 || v < 0 || u >= 1 || v >= 1))
  )
    return null;
  if (!canMapSource) return undefined;

  let point = { x: u, y: v };
  if (crop) {
    const radians = (crop.angle * Math.PI) / 180;
    const dx = (u - 0.5) * output.width;
    const dy = (v - 0.5) * output.height;
    point = {
      x:
        (crop.centerX + dx * Math.cos(radians) - dy * Math.sin(radians)) /
        scan.width,
      y:
        (crop.centerY + dx * Math.sin(radians) + dy * Math.cos(radians)) /
        scan.height,
    };
  }
  if (point.x < 0 || point.x >= 1 || point.y < 0 || point.y >= 1) return null;
  return unorientPoint(point, orientation);
}
