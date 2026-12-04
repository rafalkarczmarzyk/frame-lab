import { mapCrop, type FrameCrop } from '../../../../core/src/frame-crop';
import {
  originalOrientation,
  orientedSize,
  orientPoint,
} from '../../../../core/src/photo-orientation';

export function renderPhotoOverview(
  source: CanvasImageSource,
  sourceSize: { width: number; height: number },
  crop: FrameCrop,
  orientation = originalOrientation,
  format = 'image/png',
  matte?: string,
) {
  const size = orientedSize(sourceSize, orientation);
  const rect = mapCrop(crop.rect, (point) => orientPoint(point, orientation));
  const width = rect.width * size.width;
  const height = rect.height * size.height;
  const scale = Math.min(1, 320 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) return '';
  context.fillStyle = 'black';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.scale(canvas.width / width, canvas.height / height);
  const angle = crop.angle * (orientation.mirrored ? -1 : 1);
  context.rotate((-angle * Math.PI) / 180);
  context.translate(
    ((1 - rect.width) / 2 - rect.x) * size.width,
    ((1 - rect.height) / 2 - rect.y) * size.height,
  );
  context.scale(orientation.mirrored ? -1 : 1, 1);
  context.rotate((orientation.quarterTurns * Math.PI) / 2);
  if (matte) {
    context.fillStyle = matte;
    context.fillRect(
      -sourceSize.width / 2,
      -sourceSize.height / 2,
      sourceSize.width,
      sourceSize.height,
    );
  }
  context.drawImage(
    source,
    -sourceSize.width / 2,
    -sourceSize.height / 2,
    sourceSize.width,
    sourceSize.height,
  );
  return canvas.toDataURL(format);
}
