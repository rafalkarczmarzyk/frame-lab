import {
  calibrateColorNegative,
  renderColorNegative,
  renderColorNegative16,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import type { PhotoOrientation } from '../../../../core/src/photo-orientation';
import { readLinearPpm, readRaster } from './read-negative-source';
import { encodeTiff16, type TiffCompression } from './export-tiff';

type Format = 'tiff' | 'png' | 'jpg';
type Input = {
  file?: File;
  linearPpm?: ArrayBuffer;
  format: Format;
  quality: number;
  compression: TiffCompression;
  adjustments: NegativeAdjustments;
  orientation: PhotoOrientation;
};

function orientRgb16(
  sourceRgb: Uint16Array,
  width: number,
  height: number,
  orientation: PhotoOrientation,
) {
  const quarterTurns = ((orientation.quarterTurns % 4) + 4) % 4;
  if (!quarterTurns && !orientation.mirrored)
    return { rgb: sourceRgb, width, height };
  const outWidth = quarterTurns % 2 ? height : width;
  const outHeight = quarterTurns % 2 ? width : height;
  const rgb = new Uint16Array(outWidth * outHeight * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let targetX = x;
      let targetY = y;
      if (quarterTurns === 1) {
        targetX = height - 1 - y;
        targetY = x;
      } else if (quarterTurns === 2) {
        targetX = width - 1 - x;
        targetY = height - 1 - y;
      } else if (quarterTurns === 3) {
        targetX = y;
        targetY = width - 1 - x;
      }
      if (orientation.mirrored) targetX = outWidth - 1 - targetX;
      const source = (y * width + x) * 3;
      const target = (targetY * outWidth + targetX) * 3;
      rgb[target] = sourceRgb[source] ?? 0;
      rgb[target + 1] = sourceRgb[source + 1] ?? 0;
      rgb[target + 2] = sourceRgb[source + 2] ?? 0;
    }
  }
  return { rgb, width: outWidth, height: outHeight };
}

async function render(input: Input) {
  const source = input.linearPpm
    ? readLinearPpm(input.linearPpm)
    : input.file
      ? await readRaster(input.file, true)
      : undefined;
  input.linearPpm = undefined;
  if (!source) throw Error('The photo source is missing.');
  const frame = calibrateColorNegative(
    source.rgb,
    source.width,
    source.height,
    source.alpha,
  );
  if (input.format === 'tiff') {
    const rendered = renderColorNegative16(frame, input.adjustments);
    const oriented = orientRgb16(
      rendered.rgb,
      rendered.width,
      rendered.height,
      input.orientation,
    );
    return encodeTiff16(
      oriented.rgb,
      oriented.width,
      oriented.height,
      input.compression,
    );
  }
  const rendered = renderColorNegative(frame, input.adjustments, 1);
  const sourceCanvas = new OffscreenCanvas(rendered.width, rendered.height);
  const sourceContext = sourceCanvas.getContext('2d');
  if (!sourceContext) throw Error('Could not prepare the exported image.');
  sourceContext.putImageData(
    new ImageData(rendered.rgba, rendered.width, rendered.height),
    0,
    0,
  );
  const quarterTurns = ((input.orientation.quarterTurns % 4) + 4) % 4;
  const width = quarterTurns % 2 ? rendered.height : rendered.width;
  const height = quarterTurns % 2 ? rendered.width : rendered.height;
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw Error('Could not orient the exported image.');
  context.translate(width / 2, height / 2);
  context.scale(input.orientation.mirrored ? -1 : 1, 1);
  context.rotate((quarterTurns * Math.PI) / 2);
  context.drawImage(sourceCanvas, -rendered.width / 2, -rendered.height / 2);
  sourceCanvas.width = sourceCanvas.height = 0;
  const mimeType = input.format === 'jpg' ? 'image/jpeg' : 'image/png';
  const blob = await canvas.convertToBlob({
    type: mimeType,
    ...(input.format === 'jpg' ? { quality: input.quality } : {}),
  });
  if (blob.type !== mimeType)
    throw Error('The browser could not encode this format.');
  return blob;
}

self.onmessage = async ({ data }: MessageEvent<Input>) => {
  try {
    const blob = await render(data);
    self.postMessage({ blob } satisfies { blob: Blob });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'Could not render photo.',
    } satisfies { error: string });
  }
};
