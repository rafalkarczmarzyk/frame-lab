const levels = 65_536;
const channelPowers = [1.16, 1.08, 0.93];
const luminanceWeights = [0.2126, 0.7152, 0.0722];

export const defaultNegativeAdjustments = {
  referenceExponent: 1,
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  temperature: 0,
  tint: 0,
  shadowTemperature: 0,
  shadowTint: 0,
  highlightTemperature: 0,
  highlightTint: 0,
  saturation: 0,
};
export type ColorSettings = typeof defaultNegativeAdjustments;

export function snapshotColorSettings({
  referenceExponent,
  exposure,
  contrast,
  highlights,
  shadows,
  whites,
  blacks,
  temperature,
  tint,
  shadowTemperature,
  shadowTint,
  highlightTemperature,
  highlightTint,
  saturation,
}: NegativeAdjustments): ColorSettings {
  return {
    referenceExponent,
    exposure,
    contrast,
    highlights,
    shadows,
    whites,
    blacks,
    temperature,
    tint,
    shadowTemperature,
    shadowTint,
    highlightTemperature,
    highlightTint,
    saturation,
  };
}

export type FilmBase = readonly [red: number, green: number, blue: number];
export type NegativeAdjustments = ColorSettings & {
  filmBase?: FilmBase;
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));

function percentile(values: number[], fraction: number, fallback: number) {
  if (!values.length) return fallback;
  values.sort((a, b) => a - b);
  return values[Math.floor((values.length - 1) * fraction)] ?? fallback;
}

/** Sample a uniform, unclipped patch in the original linear RGB scan. */
export function sampleFilmBase(
  {
    rgb,
    width,
    height,
    alpha,
  }: { rgb: Uint16Array; width: number; height: number; alpha?: Uint8Array },
  { x, y }: { x: number; y: number },
): FilmBase | undefined {
  if (!(x >= 0 && x < 1 && y >= 0 && y < 1)) return;
  const radius = Math.max(
    2,
    Math.min(12, Math.round(Math.min(width, height) * 0.003)),
  );
  const centerX = Math.floor(x * width);
  const centerY = Math.floor(y * height);
  const left = Math.max(0, centerX - radius);
  const top = Math.max(0, centerY - radius);
  const right = Math.min(width, centerX + radius + 1);
  const bottom = Math.min(height, centerY + radius + 1);
  const channels: [number[], number[], number[]] = [[], [], []];
  for (let row = top; row < bottom; row++) {
    for (let column = left; column < right; column++) {
      const pixel = row * width + column;
      const i = pixel * 3;
      const red = rgb[i] ?? 0;
      const green = rgb[i + 1] ?? 0;
      const blue = rgb[i + 2] ?? 0;
      if (
        (alpha && alpha[pixel] !== 255) ||
        Math.min(red, green, blue) < 128 ||
        Math.max(red, green, blue) >= 65_000
      )
        continue;
      channels[0].push(red);
      channels[1].push(green);
      channels[2].push(blue);
    }
  }
  if (channels[0].length < Math.max(3, (right - left) * (bottom - top) * 0.8))
    return;
  for (const channel of channels) {
    channel.sort((a, b) => a - b);
    const low = channel[Math.floor((channel.length - 1) * 0.1)];
    const high = channel[Math.floor((channel.length - 1) * 0.9)];
    if (low === undefined || high === undefined || high > low * 1.15) return;
  }
  const median = (channel: number[]) => channel[Math.floor(channel.length / 2)];
  const red = median(channels[0]);
  const green = median(channels[1]);
  const blue = median(channels[2]);
  if (red === undefined || green === undefined || blue === undefined) return;
  return [red, green, blue];
}

/** Estimate the film base and tonal range once for a decoded frame. */
export function calibrateColorNegative(
  rgb: Uint16Array,
  width: number,
  height: number,
  alpha?: Uint8Array,
  base?: FilmBase,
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
      base?.[channel] ??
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
  const pivot = Math.max(0.01, percentile([...luminance], 0.5, 1));
  const white = Math.max(0.01, percentile(luminance, 0.992, 1));
  const black = Math.min(white * 0.15, percentile(luminance, 0.02, 0));
  return { rgb, width, height, alpha, curves, pivot, black, white };
}

export function renderColorNegative(
  frame: ReturnType<typeof calibrateColorNegative>,
  adjustments: NegativeAdjustments,
  step: number,
) {
  const { pixels, ...size } = render(frame, adjustments, step, 8, 4);
  return { rgba: pixels as Uint8ClampedArray<ArrayBuffer>, ...size };
}

export function renderColorNegative16(
  frame: ReturnType<typeof calibrateColorNegative>,
  adjustments: NegativeAdjustments,
  step = 1,
) {
  const { pixels, ...size } = render(frame, adjustments, step, 16, 3);
  return { rgb: pixels as Uint16Array<ArrayBuffer>, ...size };
}

function render(
  {
    rgb,
    width,
    height,
    alpha,
    curves,
    pivot,
    black,
    white,
  }: ReturnType<typeof calibrateColorNegative>,
  adjustments: NegativeAdjustments,
  step: number,
  bitDepth: 8 | 16,
  channels: 3 | 4,
) {
  const exposure = 2 ** adjustments.exposure;
  const temperature = adjustments.temperature / 100;
  const tint = adjustments.tint / 100;
  const gains = [
    2 ** (0.65 * temperature + 0.25 * tint),
    2 ** (-0.5 * tint),
    2 ** (-0.65 * temperature + 0.25 * tint),
  ];
  const exponent = adjustments.referenceExponent ?? 1;
  // Scale all three inversion powers together and preserve the neutral pivot.
  const pivotScale = pivot / Math.expm1(Math.log1p(pivot) * exponent);
  const range = white - black;
  const display = curves.map((curve) =>
    Float32Array.from(curve, (value) =>
      exponent === 1
        ? value
        : Math.expm1(Math.log1p(value) * exponent) * pivotScale,
    ),
  );
  const tableSize = 4096;
  const tone = Float32Array.from({ length: tableSize }, (_, index) => {
    const light = index / (tableSize - 1);
    const dark = 1 - light;
    return (
      (adjustments.contrast * 2.5 * light * dark * (2 * light - 1) +
        adjustments.highlights * light ** 2 * dark +
        adjustments.shadows * light * dark ** 2 +
        adjustments.whites * 0.24 * light ** 3 +
        adjustments.blacks * 0.15 * dark ** 3) /
      100
    );
  });
  const maxValue = bitDepth === 8 ? 255 : 65_535;
  const srgb = Uint16Array.from({ length: tableSize }, (_, index) => {
    const linear = index / (tableSize - 1);
    return Math.round(
      maxValue *
        (linear <= 0.0031308
          ? 12.92 * linear
          : 1.055 * linear ** (1 / 2.4) - 0.055),
    );
  });
  const saturation = 1 + adjustments.saturation / 100;
  const shadowTemperature = (adjustments.shadowTemperature * saturation) / 100;
  const shadowTint = (adjustments.shadowTint * saturation) / 100;
  const highlightTemperature =
    (adjustments.highlightTemperature * saturation) / 100;
  const highlightTint = (adjustments.highlightTint * saturation) / 100;
  const hasTonalBalance =
    shadowTemperature !== 0 ||
    shadowTint !== 0 ||
    highlightTemperature !== 0 ||
    highlightTint !== 0;
  const toDisplay = (linear: number) =>
    srgb[Math.round(clamp(linear) * (tableSize - 1))] ?? 0;
  const outWidth = Math.ceil(width / step);
  const outHeight = Math.ceil(height / step);
  const pixels =
    bitDepth === 8
      ? new Uint8ClampedArray(outWidth * outHeight * channels)
      : new Uint16Array(outWidth * outHeight * channels);
  const [red, green, blue] = display;
  const [gainRed, gainGreen, gainBlue] = gains;
  if (!red || !green || !blue || !gainRed || !gainGreen || !gainBlue)
    throw Error('Could not prepare color conversion.');
  for (let y = 0, j = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step, j += channels) {
      const pixel = y * width + x;
      const i = pixel * 3;
      const r = (red[rgb[i] ?? 0] ?? 0) * gainRed;
      const g = (green[rgb[i + 1] ?? 0] ?? 0) * gainGreen;
      const b = (blue[rgb[i + 2] ?? 0] ?? 0) * gainBlue;
      const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const normalized = Math.max(0, (luminance * exposure - black) / range);
      // Map luminance once for all channels, with a continuous highlight shoulder.
      const light =
        normalized <= 0.7 ? normalized : 1 - 0.09 / (normalized - 0.4);
      const scale = luminance > 0 ? light / luminance : 0;
      const peak = Math.max(r, g, b) * scale - light;
      const chroma = peak > 1 - light ? (1 - light) / peak : 1;
      const color = scale * chroma * saturation;
      const offset = tone[Math.round(clamp(light) * (tableSize - 1))] ?? 0;
      let redShift = 0;
      let greenShift = 0;
      let blueShift = 0;
      if (hasTonalBalance) {
        const dark = 1 - light;
        const shadowWeight = light * dark ** 2;
        const highlightWeight = light ** 2 * dark;
        const warmth =
          shadowTemperature * shadowWeight +
          highlightTemperature * highlightWeight;
        const tint =
          shadowTint * shadowWeight + highlightTint * highlightWeight;
        const redDelta = warmth + tint * 0.5;
        const blueDelta = -warmth + tint * 0.5;
        // Center the color shifts so they preserve the pixel's luminance.
        const center = 0.2126 * redDelta - 0.7152 * tint + 0.0722 * blueDelta;
        redShift = redDelta - center;
        greenShift = -tint - center;
        blueShift = blueDelta - center;
      }
      pixels[j] = toDisplay(
        light + (r - luminance) * color + offset + redShift,
      );
      pixels[j + 1] = toDisplay(
        light + (g - luminance) * color + offset + greenShift,
      );
      pixels[j + 2] = toDisplay(
        light + (b - luminance) * color + offset + blueShift,
      );
      if (channels === 4) pixels[j + 3] = alpha?.[pixel] ?? 255;
    }
  }
  return { pixels, width: outWidth, height: outHeight };
}
