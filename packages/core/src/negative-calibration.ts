import type { FrameCrop } from './frame-crop';
import { type AnalysisLevels, type FilmBase } from './negative-adjustments';
import { inversionCurves } from './negative-inversion';

const defaultAnalysisMargin = 0.05;

const luminanceWeights = [0.2126, 0.7152, 0.0722];

export function percentile(
  values: number[],
  fraction: number,
  fallback: number,
) {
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
  const centerX = Math.floor(x * width);
  const centerY = Math.floor(y * height);
  const center = (centerY * width + centerX) * 3;
  const isUsable = (i: number) => {
    const red = rgb[i] ?? 0;
    const green = rgb[i + 1] ?? 0;
    const blue = rgb[i + 2] ?? 0;
    return (
      (!alpha || alpha[i / 3] === 255) &&
      Math.min(red, green, blue) >= 128 &&
      Math.max(red, green, blue) < 65_000
    );
  };
  if (!isUsable(center)) return;

  const samplePatch = (
    radiusX: number,
    radiusY: number,
  ): FilmBase | undefined => {
    const left = Math.max(0, centerX - radiusX);
    const top = Math.max(0, centerY - radiusY);
    const right = Math.min(width, centerX + radiusX + 1);
    const bottom = Math.min(height, centerY + radiusY + 1);
    const channels: [number[], number[], number[]] = [[], [], []];
    for (let row = top; row < bottom; row++) {
      for (let column = left; column < right; column++) {
        const i = (row * width + column) * 3;
        if (!isUsable(i)) continue;
        channels[0].push(rgb[i]!);
        channels[1].push(rgb[i + 1]!);
        channels[2].push(rgb[i + 2]!);
      }
    }
    if (channels[0].length < Math.max(3, (right - left) * (bottom - top) * 0.8))
      return;
    for (const [index, channel] of channels.entries()) {
      channel.sort((a, b) => a - b);
      const low = channel[Math.floor((channel.length - 1) * 0.1)]!;
      const high = channel[Math.floor((channel.length - 1) * 0.9)]!;
      const clicked = rgb[center + index]!;
      if (Math.max(high, clicked) > Math.min(low, clicked) * 1.15) return;
    }
    const median = (channel: number[]) =>
      channel[Math.floor(channel.length / 2)]!;
    return [median(channels[0]), median(channels[1]), median(channels[2])];
  };

  // Keep the sample centered on the click, even at full RAW resolution.
  // A one-pixel-wide film edge can still have three clean pixels along it.
  const base = samplePatch(1, 1) ?? samplePatch(1, 0) ?? samplePatch(0, 1);
  if (!base) return;

  // A valid mask transmits at least as much light as almost all of the image.
  // Allow some variation from scan lighting, dust and specular reflections.
  const interior = scanInteriorSamples(rgb, width, height, alpha);
  if (!interior.length) return;
  for (const [channel, value] of base.entries()) {
    const aboveBase = interior.filter((i) => rgb[i + channel]! > value * 1.03);
    if (aboveBase.length > interior.length * 0.2) return;
  }
  return base;
}

export function defaultAnalysisArea(width: number, height: number): FrameCrop {
  const marginX = Math.floor(width * defaultAnalysisMargin);
  const marginY = Math.floor(height * defaultAnalysisMargin);
  return {
    rect: {
      x: marginX / width,
      y: marginY / height,
      width: (width - 2 * marginX) / width,
      height: (height - 2 * marginY) / height,
    },
    angle: 0,
  };
}

function scanInteriorSamples(
  rgb: Uint16Array,
  width: number,
  height: number,
  alpha?: Uint8Array,
) {
  const marginX = Math.floor(width * defaultAnalysisMargin);
  const marginY = Math.floor(height * defaultAnalysisMargin);
  return scanSamples(rgb, width, alpha, {
    left: marginX,
    top: marginY,
    right: width - marginX,
    bottom: height - marginY,
    stride: Math.max(1, Math.ceil(Math.sqrt((width * height) / 30_000))),
  });
}

function scanSamples(
  rgb: Uint16Array,
  width: number,
  alpha: Uint8Array | undefined,
  bounds: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    stride: number;
  },
  contains?: (x: number, y: number) => boolean,
) {
  const { left, top, right, bottom, stride } = bounds;
  const sample: number[] = [];
  for (let y = top; y < bottom; y += stride) {
    for (let x = left; x < right; x += stride) {
      if (contains && !contains(x + 0.5, y + 0.5)) continue;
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
  return sample;
}

/** Estimate the film base and tonal range once for a decoded frame. */
export function calibrateColorNegative(
  rgb: Uint16Array,
  width: number,
  height: number,
  alpha?: Uint8Array,
  base?: FilmBase,
  reference?: AnalysisLevels,
) {
  if (reference) {
    return {
      rgb,
      width,
      height,
      alpha,
      curves: inversionCurves(reference.base),
      filmBase: reference.base,
      pivot: reference.pivot,
      black: reference.black,
      white: reference.white,
    };
  }
  return calibrateSamples(
    rgb,
    width,
    height,
    alpha,
    base,
    scanInteriorSamples(rgb, width, height, alpha),
  );
}

/** Analyze a rotated rectangle in source coordinates, without resampling the scan. */
export function calibrateColorNegativeArea(
  {
    rgb,
    width,
    height,
    alpha,
  }: Pick<CalibratedFrame, 'rgb' | 'width' | 'height'> & { alpha?: Uint8Array },
  { rect, angle }: FrameCrop,
  base?: FilmBase,
) {
  if (
    ![rect.x, rect.y, rect.width, rect.height, angle].every(Number.isFinite) ||
    rect.width <= 0 ||
    rect.height <= 0
  )
    return;

  const halfWidth = (rect.width * width) / 2;
  const halfHeight = (rect.height * height) / 2;
  const centerX = rect.x * width + halfWidth;
  const centerY = rect.y * height + halfHeight;
  const radians = (angle * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const radiusX = halfWidth * Math.abs(cosine) + halfHeight * Math.abs(sine);
  const radiusY = halfWidth * Math.abs(sine) + halfHeight * Math.abs(cosine);
  const left = Math.max(0, Math.floor(centerX - radiusX));
  const top = Math.max(0, Math.floor(centerY - radiusY));
  const right = Math.min(width, Math.ceil(centerX + radiusX));
  const bottom = Math.min(height, Math.ceil(centerY + radiusY));
  if (left >= right || top >= bottom) return;

  const stride = Math.max(
    1,
    Math.ceil(Math.sqrt(((right - left) * (bottom - top)) / 30_000)),
  );
  const sample = scanSamples(
    rgb,
    width,
    alpha,
    { left, top, right, bottom, stride },
    (x, y) => {
      const dx = x - centerX;
      const dy = y - centerY;
      return (
        Math.abs(dx * cosine + dy * sine) <= halfWidth &&
        Math.abs(-dx * sine + dy * cosine) <= halfHeight
      );
    },
  );
  // A small group of valid pixels cannot give stable tonal percentiles.
  if (sample.length < 16) return;
  return calibrateSamples(rgb, width, height, alpha, base, sample);
}

function calibrateSamples(
  rgb: Uint16Array,
  width: number,
  height: number,
  alpha: Uint8Array | undefined,
  base: FilmBase | undefined,
  sample: number[],
) {
  const channelBase = (channel: number) =>
    Math.max(
      1,
      base?.[channel] ??
        percentile(
          sample.map((i) => rgb[i + channel] ?? 0),
          0.99,
          65_535,
        ),
    );
  const filmBase: FilmBase = [channelBase(0), channelBase(1), channelBase(2)];
  const curves = inversionCurves(filmBase);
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
  return { rgb, width, height, alpha, curves, filmBase, pivot, black, white };
}

export type CalibratedFrame = ReturnType<typeof calibrateColorNegative>;

export function analysisLevels(frame: CalibratedFrame): AnalysisLevels {
  return {
    base: frame.filmBase,
    pivot: frame.pivot,
    black: frame.black,
    white: frame.white,
  };
}
