import {
  calibrateColorNegative,
  defaultNegativeAdjustments,
  renderColorNegative,
} from '../../../../core/src/color-negative';
import { readRasterPixels } from './read-negative-source';

export type ThumbnailResult =
  { source: Blob; positive: Blob } | { error: string };

self.onmessage = async ({ data: bitmap }: MessageEvent<ImageBitmap>) => {
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) throw Error('Could not create a photo thumbnail.');
    context.drawImage(bitmap, 0, 0);
    const source = await canvas.convertToBlob({ type: 'image/png' });
    const frame = readRasterPixels(
      context.getImageData(0, 0, canvas.width, canvas.height),
    );
    const { rgba, width, height } = renderColorNegative(
      calibrateColorNegative(frame.rgb, frame.width, frame.height, frame.alpha),
      defaultNegativeAdjustments,
      1,
    );
    context.putImageData(new ImageData(rgba, width, height), 0, 0);
    const positive = await canvas.convertToBlob({ type: 'image/webp' });
    self.postMessage({ source, positive } satisfies ThumbnailResult);
  } catch {
    self.postMessage({
      error: 'Could not create a photo thumbnail.',
    } satisfies ThumbnailResult);
  } finally {
    bitmap.close();
  }
};
