import {
  adjustmentAnalysis,
  inversionRatio,
  type NegativeAdjustments,
  type NeutralPoint,
} from './negative-adjustments';
import {
  analysisLevels,
  calibrateColorNegative,
  calibrateColorNegativeArea,
  type CalibratedFrame,
  percentile,
  sampleFilmBase,
} from './negative-calibration';
import {
  channelPowers,
  invertChannel,
  prepareInversion,
} from './negative-inversion';

export type NeutralCalibration = Required<
  Pick<
    NegativeAdjustments,
    'redRatio' | 'blueRatio' | 'neutralGains' | 'neutralAnalysis'
  >
>;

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
