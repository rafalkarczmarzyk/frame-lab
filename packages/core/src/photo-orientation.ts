export interface PhotoOrientation {
  quarterTurns: number;
  mirrored: boolean;
}

export type OrientationAction =
  'left' | 'right' | 'horizontal' | 'vertical' | 'reset';

export const originalOrientation: PhotoOrientation = {
  quarterTurns: 0,
  mirrored: false,
};

/** Reflect after rotating, so the flip buttons refer to the displayed axes. */
export function changeOrientation(
  orientation: PhotoOrientation,
  action: OrientationAction,
): PhotoOrientation {
  const { quarterTurns, mirrored } = orientation;
  switch (action) {
    case 'reset':
      return originalOrientation;
    case 'horizontal':
      return { quarterTurns, mirrored: !mirrored };
    case 'vertical':
      return { quarterTurns: (quarterTurns + 2) % 4, mirrored: !mirrored };
    default: {
      const direction = (action === 'right' ? 1 : -1) * (mirrored ? -1 : 1);
      return { quarterTurns: (quarterTurns + direction + 4) % 4, mirrored };
    }
  }
}

export function orientedSize<T extends { width: number; height: number }>(
  size: T,
  orientation: PhotoOrientation,
) {
  return orientation.quarterTurns % 2
    ? { width: size.height, height: size.width }
    : size;
}

type Point = { x: number; y: number };

function rotatePoint({ x, y }: Point, turns: number): Point {
  switch (turns) {
    case 1:
      return { x: 1 - y, y: x };
    case 2:
      return { x: 1 - x, y: 1 - y };
    case 3:
      return { x: y, y: 1 - x };
    default:
      return { x, y };
  }
}

/** Points are normalized to the source or displayed rectangle respectively. */
export function orientPoint(
  point: Point,
  orientation: PhotoOrientation,
): Point {
  const { x, y } = rotatePoint(point, orientation.quarterTurns);
  return { x: orientation.mirrored ? 1 - x : x, y };
}

export function unorientPoint(
  point: Point,
  orientation: PhotoOrientation,
): Point {
  const x = orientation.mirrored ? 1 - point.x : point.x;
  return rotatePoint({ x, y: point.y }, (4 - orientation.quarterTurns) % 4);
}
