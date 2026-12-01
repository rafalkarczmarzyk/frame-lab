import type { CSSProperties } from 'react';
import type { PhotoOrientation } from '../../../core/src/photo-orientation';

/** The image's parent supplies the dimensions of the displayed rectangle. */
export function orientedImageStyle(
  orientation?: PhotoOrientation,
): CSSProperties | undefined {
  if (!orientation || (!orientation.quarterTurns && !orientation.mirrored))
    return;
  const sideways = orientation.quarterTurns % 2 !== 0;
  return {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: sideways ? '100cqh' : '100cqw',
    height: sideways ? '100cqw' : '100cqh',
    maxWidth: 'none',
    transform: `translate(-50%, -50%) scaleX(${orientation.mirrored ? -1 : 1}) rotate(${orientation.quarterTurns * 90}deg)`,
  };
}
