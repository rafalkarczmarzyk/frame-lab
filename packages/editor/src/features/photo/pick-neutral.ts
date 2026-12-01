import type { NegativeAdjustments } from '../../../../core/src/color-negative';

const limit = (value: number) =>
  Math.round(Math.max(-100, Math.min(100, value)));
const toLinear = (value: number) => {
  const srgb = value / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
};

/** Estimate a temperature and tint correction from a small displayed patch. */
export function pickNeutral(
  image: ImageBitmap,
  x: number,
  y: number,
  settings: NegativeAdjustments,
) {
  const width = Math.min(9, image.width);
  const height = Math.min(9, image.height);
  const left = Math.max(
    0,
    Math.min(image.width - width, Math.round(x - width / 2)),
  );
  const top = Math.max(
    0,
    Math.min(image.height - height, Math.round(y - height / 2)),
  );
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) return;
  context.drawImage(image, left, top, width, height, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  const temperatures: number[] = [];
  const tints: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    if (data[i + 3] !== 255 || Math.min(r, g, b) < 8 || Math.max(r, g, b) > 247)
      continue;
    const red = toLinear(r);
    const green = toLinear(g);
    const blue = toLinear(b);
    temperatures.push(Math.log2(blue / red) / 1.3);
    tints.push(Math.log2(green / Math.sqrt(red * blue)) / 0.75);
  }
  if (!temperatures.length) return;
  const median = (values: number[]) =>
    values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
  return {
    temperature: limit(settings.temperature + 100 * median(temperatures)),
    tint: limit(settings.tint + 100 * median(tints)),
  };
}
