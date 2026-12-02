import {
  calibrateColorNegative,
  renderColorNegative,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import { readLinearPpm, readRaster } from './read-negative-source';

export type NegativeWorkerInput =
  | { linearPpm: ArrayBuffer }
  | { file: File }
  | { adjustments: NegativeAdjustments; draft: boolean };
export type NegativeWorkerResult =
  { ready: true } | { image: ImageBitmap; overview: Blob } | { error: string };
let frame: ReturnType<typeof calibrateColorNegative> | undefined;

self.onmessage = async ({ data }: MessageEvent<NegativeWorkerInput>) => {
  try {
    if (!('adjustments' in data)) {
      const { rgb, width, height, alpha } =
        'linearPpm' in data
          ? readLinearPpm(data.linearPpm)
          : await readRaster(data.file);
      frame = calibrateColorNegative(rgb, width, height, alpha);
      self.postMessage({ ready: true } satisfies NegativeWorkerResult);
      return;
    }
    if (!frame) throw Error('The scan is not ready.');
    const { rgba, width, height } = renderColorNegative(
      frame,
      data.adjustments,
      data.draft ? 3 : 1,
    );
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw Error('Could not render the positive.');
    context.putImageData(new ImageData(rgba, width, height), 0, 0);
    const scale = Math.min(1, 320 / Math.max(width, height));
    const overviewCanvas = new OffscreenCanvas(
      Math.max(1, Math.round(width * scale)),
      Math.max(1, Math.round(height * scale)),
    );
    const overviewContext = overviewCanvas.getContext('2d');
    if (!overviewContext)
      throw Error('Could not render the positive overview.');
    overviewContext.drawImage(
      canvas,
      0,
      0,
      overviewCanvas.width,
      overviewCanvas.height,
    );
    const overview = await overviewCanvas.convertToBlob();
    const image = canvas.transferToImageBitmap();
    self.postMessage({ image, overview } satisfies NegativeWorkerResult, {
      transfer: [image],
    });
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error
          ? error.message
          : 'Could not render the positive.',
    } satisfies NegativeWorkerResult);
  }
};
