const levels = 65_536;
const channelPowers = [1.16, 1.08, 0.93];
const luminanceWeights = [0.2126, 0.7152, 0.0722];

function percentile(values: number[], fraction: number, fallback: number) {
  if (!values.length) return fallback;
  values.sort((a, b) => a - b);
  return values[Math.floor((values.length - 1) * fraction)] ?? fallback;
}

/** Render an automatic positive from interleaved linear RGB16 samples. */
export function invertColorNegative(
  rgb: Uint16Array,
  width: number,
  height: number,
  alpha?: Uint8Array,
) {
  const stride = Math.max(1, Math.ceil(Math.sqrt((width * height) / 30_000)));
  const marginX = Math.floor(width * 0.05);
  const marginY = Math.floor(height * 0.05);
  const sample: number[] = [];
  for (let y = marginY; y < height - marginY; y += stride) {
    for (let x = marginX; x < width - marginX; x += stride) {
      const pixel = y * width + x;
      const i = pixel * 3;
      if (
        (alpha && alpha[pixel] !== 255) ||
        rgb[i] === 65_535 ||
        rgb[i + 1] === 65_535 ||
        rgb[i + 2] === 65_535
      )
        continue;
      sample.push(i);
    }
  }
  const curves = channelPowers.map((power, channel) => {
    const filmBase = Math.max(
      1,
      percentile(
        sample.map((i) => rgb[i + channel] ?? 0),
        0.99,
        65_535,
      ),
    );
    return Float32Array.from({ length: levels }, (_, value) => {
      const transmission = Math.max(0.0001, Math.min(1, value / filmBase));
      return Math.expm1(-Math.log(transmission) * power);
    });
  });
  const luminance = sample.map((i) =>
    curves.reduce(
      (sum, curve, channel) =>
        sum +
        (curve[rgb[i + channel] ?? 0] ?? 0) * (luminanceWeights[channel] ?? 0),
      0,
    ),
  );
  const white = Math.max(0.01, percentile(luminance, 0.992, 1));
  const display = curves.map((curve) =>
    Uint8Array.from(curve, (value) => {
      const linear = (value / white) ** 1.18;
      const mapped = Math.min(1, (1.28 * linear) / (linear + 0.72));
      const srgb =
        mapped <= 0.0031308
          ? 12.92 * mapped
          : 1.055 * mapped ** (1 / 2.4) - 0.055;
      return Math.round(srgb * 255);
    }),
  );
  const rgba = new Uint8ClampedArray(width * height * 4);
  const [red, green, blue] = display;
  if (!red || !green || !blue) return rgba;
  for (let pixel = 0, i = 0, j = 0; j < rgba.length; pixel++, i += 3, j += 4) {
    rgba[j] = red[rgb[i] ?? 0] ?? 0;
    rgba[j + 1] = green[rgb[i + 1] ?? 0] ?? 0;
    rgba[j + 2] = blue[rgb[i + 2] ?? 0] ?? 0;
    rgba[j + 3] = alpha?.[pixel] ?? 255;
  }
  return rgba;
}
