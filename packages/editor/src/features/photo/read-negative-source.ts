import { validateImageSize } from './limits';

export function readLinearPpm(bytes: ArrayBuffer) {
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

export async function readRaster(file: File, fullResolution = false) {
  const source = await createImageBitmap(file);
  try {
    return readBitmapPixels(source, fullResolution);
  } finally {
    source.close();
  }
}

export function previewRasterSize(
  width: number,
  height: number,
  maxEdge = 3072,
) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function readBitmapPixels(
  source: ImageBitmap,
  fullResolution: boolean,
  maxEdge?: number,
) {
  validateImageSize(source.width, source.height);
  const { width, height } = fullResolution
    ? source
    : previewRasterSize(source.width, source.height, maxEdge);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw Error('Could not read the scan pixels.');
  context.drawImage(source, 0, 0, width, height);
  return readRasterPixels(context.getImageData(0, 0, width, height));
}

export function readRasterPixels({ data, width, height }: ImageData) {
  const rgb = new Uint16Array(width * height * 3);
  const alpha = new Uint8Array(width * height);
  const linear = Uint16Array.from({ length: 256 }, (_, value) => {
    const srgb = value / 255;
    return Math.round(
      65_535 *
        (srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4),
    );
  });
  for (let pixel = 0, i = 0, j = 0; i < data.length; pixel++, i += 4, j += 3) {
    rgb[j] = linear[data[i] ?? 0] ?? 0;
    rgb[j + 1] = linear[data[i + 1] ?? 0] ?? 0;
    rgb[j + 2] = linear[data[i + 2] ?? 0] ?? 0;
    alpha[pixel] = data[i + 3] ?? 255;
  }
  return { rgb, width, height, alpha };
}
