import {
  type RawDecoderSettings,
  type RawPreviewMatch,
} from './raw-preview-match';
import { prepareVignette, type VignetteCorrection } from './vignette';
import type { FrameCrop } from './frame-crop';

const levels = 65_536;
const defaultAnalysisMargin = 0.05;
const channelPowers = [1.16, 1.08, 0.93];
export const inversionRatio = { min: 0.25, max: 4, step: 0.01 };
const luminanceWeights = [0.2126, 0.7152, 0.0722];

export const defaultNegativeAdjustments = {
  referenceExponent: 1,
  redRatio: 1,
  blueRatio: 1,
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
  redRatio = 1,
  blueRatio = 1,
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
    redRatio,
    blueRatio,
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
export type AnalysisLevels = {
  base: FilmBase;
  pivot: number;
  black: number;
  white: number;
};
export type AreaAnalysis = AnalysisLevels & { area: FrameCrop };
export const minimumTonalSpan = 0.0001;
export const inputLevelMax = 255;
export const tonalInputHistogramBins = 256;
const inputLevelStops = 16;
const inputLevelReference = 0.01;
export const midtoneGammaRange = { min: 0.1, max: 9.99 };

export function encodeInputLevel(luminance: number) {
  return Math.min(
    inputLevelMax,
    (Math.log1p(Math.max(0, luminance) / inputLevelReference) / Math.LN2) *
      (inputLevelMax / inputLevelStops),
  );
}

export function decodeInputLevel(level: number) {
  const bounded = Math.min(inputLevelMax, Math.max(0, level));
  return (
    inputLevelReference *
    Math.expm1((bounded * inputLevelStops * Math.LN2) / inputLevelMax)
  );
}

export type NegativeAdjustments = Omit<
  ColorSettings,
  'redRatio' | 'blueRatio'
> &
  Partial<Pick<ColorSettings, 'redRatio' | 'blueRatio'>> & {
    filmBase?: FilmBase;
    filmBasePoint?: NeutralPoint;
    analysisArea?: FrameCrop;
    neutralPoints?: readonly [NeutralPoint, NeutralPoint];
    colorSample?: { mode: ColorPickerMode; point: NeutralPoint };
    neutralGains?: readonly [red: number, blue: number];
    neutralAnalysis?: AnalysisLevels & {
      points: readonly [NeutralPoint, NeutralPoint];
    };
    areaAnalysis?: AreaAnalysis;
    tonalAnalysis?: AnalysisLevels;
    automaticAnalysis?: AnalysisLevels;
    blackPoint?: number;
    whitePoint?: number;
    midtoneGamma?: number;
    vignette?: VignetteCorrection;
    bypassInversion?: boolean;
    rawDecoder?: RawDecoderSettings;
    rawMatch?: RawPreviewMatch;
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

function inversionCurves(filmBase: FilmBase) {
  return channelPowers.map((power, channel) =>
    Float32Array.from({ length: levels }, (_, value) =>
      invertChannel(value, filmBase[channel]!, power),
    ),
  );
}

function invertChannel(value: number, base: number, power: number) {
  const transmission = Math.max(0.0001, Math.min(1, value / base));
  return Math.expm1(-Math.log(transmission) * power);
}

type CalibratedFrame = ReturnType<typeof calibrateColorNegative>;
export type NeutralPoint = { x: number; y: number };
export type NeutralCalibration = Required<
  Pick<
    NegativeAdjustments,
    'redRatio' | 'blueRatio' | 'neutralGains' | 'neutralAnalysis'
  >
>;

export function analysisLevels(frame: CalibratedFrame): AnalysisLevels {
  return {
    base: frame.filmBase,
    pivot: frame.pivot,
    black: frame.black,
    white: frame.white,
  };
}

export function adjustmentAnalysis(adjustments: NegativeAdjustments) {
  return (
    adjustments.neutralAnalysis ??
    adjustments.areaAnalysis ??
    adjustments.tonalAnalysis ??
    adjustments.automaticAnalysis
  );
}

export const linearScanLevels = { black: 0, white: 1 };

export function effectiveTonalRange(
  automatic: Pick<AnalysisLevels, 'black' | 'white'>,
  {
    blackPoint,
    whitePoint,
  }: Pick<NegativeAdjustments, 'blackPoint' | 'whitePoint'>,
) {
  const blackIsManual =
    blackPoint !== undefined && Number.isFinite(blackPoint) && blackPoint >= 0;
  const whiteIsManual =
    whitePoint !== undefined &&
    Number.isFinite(whitePoint) &&
    whitePoint >= minimumTonalSpan;
  if (!blackIsManual && !whiteIsManual) return automatic;

  const black = blackIsManual ? blackPoint : automatic.black;
  const white = whiteIsManual ? whitePoint : automatic.white;
  if (blackIsManual && !whiteIsManual)
    return { black, white: Math.max(white, black + minimumTonalSpan) };
  return { black: Math.min(black, white - minimumTonalSpan), white };
}

function neutralSample(frame: CalibratedFrame, { x, y }: NeutralPoint) {
  const { rgb, width, height, alpha } = frame;
  const cx = Math.floor(x * width);
  const cy = Math.floor(y * height);
  if (
    !Number.isFinite(cx + cy) ||
    cx < 0 ||
    cy < 0 ||
    cx >= width ||
    cy >= height
  )
    return;
  const radius = Math.max(2, Math.round(Math.min(width, height) * 0.004));
  const channels: number[][] = [[], [], []];
  let total = 0;
  for (
    let row = Math.max(0, cy - radius);
    row <= Math.min(height - 1, cy + radius);
    row++
  ) {
    for (
      let col = Math.max(0, cx - radius);
      col <= Math.min(width - 1, cx + radius);
      col++
    ) {
      total++;
      const pixel = row * width + col;
      const i = pixel * 3;
      if (alpha && alpha[pixel] !== 255) continue;
      const r = rgb[i]!,
        g = rgb[i + 1]!,
        b = rgb[i + 2]!;
      if (Math.min(r, g, b) <= 7 || Math.max(r, g, b) >= 65528) continue;
      channels[0]!.push(r);
      channels[1]!.push(g);
      channels[2]!.push(b);
    }
  }
  if (channels[0]!.length < Math.max(9, total * 0.9)) return;
  return channels.map((values) => percentile(values, 0.5, 0));
}

export function calibrateNeutralSpots(
  frame: CalibratedFrame,
  points: readonly [NeutralPoint, NeutralPoint],
  referenceExponent: number,
): NeutralCalibration | undefined {
  const first = neutralSample(frame, points[0]);
  const second = neutralSample(frame, points[1]);
  if (!first || !second) return;
  const response = (sample: number[], channel: number, ratio: number) =>
    invertChannel(
      sample[channel]!,
      frame.filmBase[channel]!,
      channelPowers[channel]! * referenceExponent * ratio,
    );
  const [dark, light] =
    response(first, 1, 1) <= response(second, 1, 1)
      ? [first, second]
      : [second, first];
  const greenDark = response(dark, 1, 1);
  const greenLight = response(light, 1, 1);
  if (greenDark <= 0.005 || greenLight / greenDark < 1.25) return;

  const fit = (channel: number) => {
    const target = Math.log(greenLight / greenDark);
    const error = (ratio: number) =>
      Math.log(
        response(light, channel, ratio) / response(dark, channel, ratio),
      ) - target;
    let { min, max } = inversionRatio;
    const lowError = error(min);
    const highError = error(max);
    if (
      !Number.isFinite(lowError) ||
      !Number.isFinite(highError) ||
      lowError > 0 ||
      highError < 0
    )
      return;
    for (let i = 0; i < 32; i++) {
      const middle = (min + max) / 2;
      if (error(middle) < 0) min = middle;
      else max = middle;
    }
    const ratio = (min + max) / 2;
    const gain = greenDark / response(dark, channel, ratio);
    if (!Number.isFinite(gain) || gain < 0.1 || gain > 10) return;
    return { ratio, gain };
  };
  const red = fit(0);
  const blue = fit(2);
  if (red && blue)
    return {
      redRatio: red.ratio,
      blueRatio: blue.ratio,
      neutralGains: [red.gain, blue.gain],
      neutralAnalysis: {
        points,
        ...analysisLevels(frame),
      },
    };
}

export type ColorPickerMode = 'neutral' | 'skin-tone';

function resolveSampledCalibration(
  frame: CalibratedFrame,
  adjustments: NegativeAdjustments,
) {
  const { filmBasePoint, analysisArea, neutralPoints } = adjustments;
  if (
    adjustments.bypassInversion ||
    (!filmBasePoint && !analysisArea && !neutralPoints)
  )
    return {
      frame,
      adjustments,
      invalidFilmBase: false,
      invalidArea: false,
      invalidNeutral: false,
    };

  const base = filmBasePoint
    ? sampleFilmBase(frame, filmBasePoint)
    : adjustments.filmBase;
  const { rgb, width, height, alpha } = frame;
  const baseline = base
    ? calibrateColorNegative(rgb, width, height, alpha, base)
    : frame;
  const area = analysisArea
    ? calibrateColorNegativeArea(frame, analysisArea, base)
    : undefined;
  const calibrated = area ?? baseline;
  const neutral = neutralPoints
    ? calibrateNeutralSpots(
        calibrated,
        neutralPoints,
        adjustments.referenceExponent,
      )
    : undefined;

  return {
    frame: calibrated,
    adjustments: {
      ...adjustments,
      automaticAnalysis: analysisLevels(calibrated),
      filmBase: base,
      areaAnalysis: undefined,
      tonalAnalysis: undefined,
      neutralAnalysis: undefined,
      neutralGains: neutral?.neutralGains,
      redRatio: neutral?.redRatio ?? adjustments.redRatio,
      blueRatio: neutral?.blueRatio ?? adjustments.blueRatio,
    },
    invalidFilmBase: !!filmBasePoint && !base,
    invalidArea: !!analysisArea && !area,
    invalidNeutral: !!neutralPoints && !neutral,
  };
}

function sampleColorBalance(
  { rgb, width, height, alpha }: CalibratedFrame,
  { mode, point }: NonNullable<NegativeAdjustments['colorSample']>,
  display: readonly (Float32Array | Float64Array)[],
  adjustments: NegativeAdjustments,
) {
  const temperatures: number[] = [];
  const tints: number[] = [];
  const left = Math.max(
    0,
    Math.min(width - 1, Math.floor(point.x * width) - 4),
  );
  const top = Math.max(
    0,
    Math.min(height - 1, Math.floor(point.y * height) - 4),
  );
  const balance = (red: number, green: number, blue: number) => ({
    temperature: Math.log2(red / blue) / 1.3,
    tint: Math.log2(Math.sqrt(red * blue) / green) / 0.75,
  });
  for (let y = top; y < Math.min(top + 9, height); y++) {
    for (let x = left; x < Math.min(left + 9, width); x++) {
      const pixel = y * width + x;
      if (alpha && alpha[pixel] !== 255) continue;
      const i = pixel * 3;
      const red = rgb[i]!;
      const green = rgb[i + 1]!;
      const blue = rgb[i + 2]!;
      const r = adjustments.bypassInversion
        ? red / 65_535
        : (display[0]?.[red] ?? 0) * (adjustments.neutralGains?.[0] ?? 1);
      const g = adjustments.bypassInversion
        ? green / 65_535
        : (display[1]?.[green] ?? 0);
      const b = adjustments.bypassInversion
        ? blue / 65_535
        : (display[2]?.[blue] ?? 0) * (adjustments.neutralGains?.[1] ?? 1);
      if (
        Math.min(r, g, b) <= 0.0001 ||
        (adjustments.bypassInversion && Math.max(red, green, blue) >= 65_000)
      )
        continue;
      const sample = balance(r, g, b);
      temperatures.push(sample.temperature);
      tints.push(sample.tint);
    }
  }
  if (!temperatures.length) return;
  const linear = (value: number) => ((value / 255 + 0.055) / 1.055) ** 2.4;
  const target =
    mode === 'skin-tone'
      ? balance(linear(200), linear(155), linear(132))
      : { temperature: 0, tint: 0 };
  const limit = (value: number) =>
    Math.round(Math.max(-100, Math.min(100, value)));
  return {
    temperature: limit(
      100 * (target.temperature - percentile(temperatures, 0.5, 0)),
    ),
    tint: limit(100 * (target.tint - percentile(tints, 0.5, 0))),
  };
}

export function hasPhotoSamples(adjustments: NegativeAdjustments) {
  return !!(
    adjustments.colorSample ||
    (!adjustments.bypassInversion &&
      (adjustments.filmBasePoint ||
        adjustments.analysisArea ||
        adjustments.neutralPoints))
  );
}

export function resolvePhotoSamples(
  frame: CalibratedFrame,
  adjustments: NegativeAdjustments,
) {
  const resolved = resolveSampledCalibration(frame, adjustments);
  const calibrated = resolved.frame;
  const settings = resolved.adjustments;
  let colorBalance: ReturnType<typeof sampleColorBalance>;
  if (settings.colorSample) {
    const pivot = adjustmentAnalysis(settings)?.pivot ?? calibrated.pivot;
    const display = settings.bypassInversion
      ? calibrated.curves
      : prepareInversion(
          calibrated.curves,
          calibrated.filmBase,
          pivot,
          settings,
        );
    colorBalance = sampleColorBalance(
      calibrated,
      settings.colorSample,
      display,
      settings,
    );
  }
  return {
    frame: calibrated,
    adjustments: {
      ...settings,
      filmBasePoint: undefined,
      analysisArea: undefined,
      neutralPoints: undefined,
      colorSample: undefined,
      ...colorBalance,
    },
    sampleStatus: {
      invalidFilmBase: resolved.invalidFilmBase,
      invalidArea: resolved.invalidArea,
      invalidNeutral: resolved.invalidNeutral,
      colorBalance,
      redRatio: settings.redRatio,
      blueRatio: settings.blueRatio,
    },
  };
}

export function renderColorNegative(
  frame: ReturnType<typeof calibrateColorNegative>,
  adjustments: NegativeAdjustments,
  step: number,
  measureTonalInput = false,
) {
  const { pixels, ...size } = render(
    frame,
    adjustments,
    step,
    8,
    4,
    measureTonalInput,
  );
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

const tableSize = 4096;

function prepareInversion(
  curves: CalibratedFrame['curves'],
  filmBase: FilmBase,
  pivot: number,
  adjustments: NegativeAdjustments,
) {
  const exponent = adjustments.referenceExponent ?? 1;
  // Scale all three inversion powers together and preserve the neutral pivot.
  const pivotScale = pivot / Math.expm1(Math.log1p(pivot) * exponent);
  const ratios = [adjustments.redRatio ?? 1, 1, adjustments.blueRatio ?? 1];
  return curves.map((curve, channel) => {
    const ratio = ratios[channel]!;
    if (ratio !== 1)
      return Float64Array.from(
        curve,
        (_, value) =>
          invertChannel(
            value,
            filmBase[channel]!,
            channelPowers[channel]! * ratio * exponent,
          ) * pivotScale,
      );
    if (exponent === 1) return curve;
    return Float64Array.from(
      curve,
      (value) => Math.expm1(Math.log1p(value) * exponent) * pivotScale,
    );
  });
}

function prepareColor(adjustments: NegativeAdjustments) {
  const temperature = adjustments.temperature / 100;
  const tint = adjustments.tint / 100;
  const gains = [
    2 ** (0.65 * temperature + 0.25 * tint),
    2 ** (-0.5 * tint),
    2 ** (-0.65 * temperature + 0.25 * tint),
  ];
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
  return {
    gains,
    saturation,
    shadowTemperature,
    shadowTint,
    highlightTemperature,
    highlightTint,
    hasTonalBalance,
  };
}

function prepareToneCurve(adjustments: NegativeAdjustments) {
  return Float32Array.from({ length: tableSize }, (_, index) => {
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
}

function prepareOutputTransfer(bitDepth: 8 | 16) {
  const maxValue = bitDepth === 8 ? 255 : 65_535;
  return Uint16Array.from({ length: tableSize }, (_, index) => {
    const linear = index / (tableSize - 1);
    return Math.round(
      maxValue *
        (linear <= 0.0031308
          ? 12.92 * linear
          : 1.055 * linear ** (1 / 2.4) - 0.055),
    );
  });
}

function render(
  frame: CalibratedFrame,
  adjustments: NegativeAdjustments,
  step: number,
  bitDepth: 8 | 16,
  channels: 3 | 4,
  measureTonalInput = false,
) {
  const {
    rgb,
    width,
    height,
    alpha,
    curves,
    filmBase,
    pivot: framePivot,
    black: frameBlack,
    white: frameWhite,
  } = frame;
  const { bypassInversion } = adjustments;
  const automatic = bypassInversion
    ? { pivot: 1, ...linearScanLevels }
    : (adjustmentAnalysis(adjustments) ?? {
        pivot: framePivot,
        black: frameBlack,
        white: frameWhite,
      });
  const { pivot } = automatic;
  const { black, white } = effectiveTonalRange(automatic, adjustments);
  const exposure = 2 ** adjustments.exposure;
  const range = white - black;
  const gamma = adjustments.midtoneGamma ?? 1;
  const vignetteGain = prepareVignette(adjustments.vignette, width, height);
  const display = bypassInversion
    ? curves
    : prepareInversion(curves, filmBase, pivot, adjustments);
  const tone = prepareToneCurve(adjustments);
  const srgb = prepareOutputTransfer(bitDepth);
  const {
    gains,
    saturation,
    shadowTemperature,
    shadowTint,
    highlightTemperature,
    highlightTint,
    hasTonalBalance,
  } = prepareColor(adjustments);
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
  const tonalInputHistogram = measureTonalInput
    ? new Uint32Array(tonalInputHistogramBins)
    : undefined;
  // Draft and settled previews use the same source sampling grid.
  const histogramStride =
    3 * Math.max(1, Math.ceil(Math.sqrt((width * height) / 100_000) / 3));
  for (let y = 0, j = 0; y < height; y += step) {
    const histogramRow = tonalInputHistogram && y % histogramStride === 0;
    for (let x = 0; x < width; x += step, j += channels) {
      const pixel = y * width + x;
      const i = pixel * 3;
      const sourceRed = rgb[i] ?? 0;
      const sourceGreen = rgb[i + 1] ?? 0;
      const sourceBlue = rgb[i + 2] ?? 0;
      const baseRed = bypassInversion
        ? sourceRed / 65_535
        : (red[sourceRed] ?? 0);
      const baseGreen = bypassInversion
        ? sourceGreen / 65_535
        : (green[sourceGreen] ?? 0);
      const baseBlue = bypassInversion
        ? sourceBlue / 65_535
        : (blue[sourceBlue] ?? 0);
      const r = baseRed * gainRed * (adjustments.neutralGains?.[0] ?? 1);
      const g = baseGreen * gainGreen;
      const b = baseBlue * gainBlue * (adjustments.neutralGains?.[1] ?? 1);
      const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const inputLight = luminance * exposure;
      if (
        histogramRow &&
        tonalInputHistogram &&
        x % histogramStride === 0 &&
        (!alpha || alpha[pixel] === 255)
      ) {
        const bin = Math.min(
          tonalInputHistogram.length - 1,
          Math.floor(
            (encodeInputLevel(inputLight) / inputLevelMax) *
              tonalInputHistogram.length,
          ),
        );
        tonalInputHistogram[bin] = (tonalInputHistogram[bin] ?? 0) + 1;
      }
      const normalized =
        Math.max(0, (inputLight - black) / range) * (vignetteGain?.(x, y) ?? 1);
      const shaped =
        gamma === 1 || normalized >= 1 ? normalized : normalized ** (1 / gamma);
      // Map luminance once for all channels, with a continuous highlight shoulder.
      const light = bypassInversion
        ? Math.min(1, shaped)
        : shaped <= 0.7
          ? shaped
          : 1 - 0.09 / (shaped - 0.4);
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
  return { pixels, width: outWidth, height: outHeight, tonalInputHistogram };
}
