import {
  calibrateColorNegative,
  renderColorNegative,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import { validateImageSize } from './limits';

export type NegativeWorkerInput =
  | { linearPpm: ArrayBuffer }
  | { file: File }
  | { adjustments: NegativeAdjustments; draft: boolean };
export type NegativeWorkerResult =
  { ready: true } | { image: ImageBitmap; overview: Blob } | { error: string };
let frame: ReturnType<typeof calibrateColorNegative> | undefined;

function readLinearPpm(bytes: ArrayBuffer) {
  const prefix = new TextDecoder().decode(bytes.slice(0, 64));
  const header = /^P6\n(\d+) (\d+)\n65535\n/u.exec(prefix);
  if (!header) throw Error('LibRaw did not return linear RGB16.');
  const width = Number(header[1]);
  const height = Number(header[2]);
  validateImageSize(width, height);
  const size = width * height * 3;
  if (bytes.byteLength !== header[0].length + size * 2)
    throw Error('The decoded RAW image is incomplete.');
  const samples = new DataView(bytes, header[0].length);
  const rgb = new Uint16Array(size);
  for (let i = 0; i < size; i++) rgb[i] = samples.getUint16(i * 2);
  return { rgb, width, height, alpha: undefined };
}

async function readRaster(file: File) {
  const source = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 3072 / Math.max(source.width, source.height));
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw Error('Could not read the scan pixels.');
    context.drawImage(source, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, width, height);
    const rgb = new Uint16Array(width * height * 3);
    const alpha = new Uint8Array(width * height);
    const linear = Uint16Array.from({ length: 256 }, (_, value) => {
      const srgb = value / 255;
      return Math.round(
        65_535 *
          (srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4),
      );
    });
    for (
      let pixel = 0, i = 0, j = 0;
      i < data.length;
      pixel++, i += 4, j += 3
    ) {
      rgb[j] = linear[data[i] ?? 0] ?? 0;
      rgb[j + 1] = linear[data[i + 1] ?? 0] ?? 0;
      rgb[j + 2] = linear[data[i + 2] ?? 0] ?? 0;
      alpha[pixel] = data[i + 3] ?? 255;
    }
    return { rgb, width, height, alpha };
  } finally {
    source.close();
  }
}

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
