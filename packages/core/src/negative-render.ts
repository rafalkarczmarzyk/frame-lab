import {
  adjustmentAnalysis,
  effectiveTonalRange,
  encodeInputLevel,
  inputLevelMax,
  linearScanLevels,
  tonalInputHistogramBins,
  type NegativeAdjustments,
} from './negative-adjustments';
import { type CalibratedFrame } from './negative-calibration';
import { prepareInversion } from './negative-inversion';
import { prepareVignette } from './vignette';

type RenderableFrame = CalibratedFrame & {
  highlightShoulder?: number;
  midtonePower?: number;
  brightness?: number;
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function renderColorNegative(
  frame: RenderableFrame,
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
  frame: RenderableFrame,
  adjustments: NegativeAdjustments,
  step = 1,
) {
  const { pixels, ...size } = render(frame, adjustments, step, 16, 3);
  return { rgb: pixels as Uint16Array<ArrayBuffer>, ...size };
}

const tableSize = 4096;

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

function encodeSrgb(linear: number) {
  return linear <= 0.0031308
    ? 12.92 * linear
    : 1.055 * linear ** (1 / 2.4) - 0.055;
}

const outputTransfer8 = Uint8Array.from({ length: tableSize }, (_, index) =>
  Math.round(255 * encodeSrgb(index / (tableSize - 1))),
);

function render(
  frame: RenderableFrame,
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
  const exposure = 2 ** (adjustments.exposure + (frame.brightness ?? 0));
  const shoulder = frame.highlightShoulder ?? 0.7;
  const shoulderRoom = 1 - shoulder;
  const midtonePower = frame.midtonePower ?? 1;
  const range = white - black;
  const gamma = adjustments.midtoneGamma ?? 1;
  const vignetteGain = prepareVignette(adjustments.vignette, width, height);
  const display = bypassInversion
    ? curves
    : prepareInversion(curves, filmBase, pivot, adjustments);
  const tone = prepareToneCurve(adjustments);
  const {
    gains,
    saturation,
    shadowTemperature,
    shadowTint,
    highlightTemperature,
    highlightTint,
    hasTonalBalance,
  } = prepareColor(adjustments);
  const toDisplay =
    bitDepth === 16
      ? (linear: number) => Math.round(65_535 * encodeSrgb(clamp(linear)))
      : (linear: number) =>
          outputTransfer8[Math.round(clamp(linear) * (tableSize - 1))] ?? 0;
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
      const profiled =
        midtonePower === 1 ? normalized : normalized ** midtonePower;
      const shaped =
        gamma === 1 || profiled >= 1 ? profiled : profiled ** (1 / gamma);
      // Map luminance once for all channels, with a continuous highlight shoulder.
      const light = bypassInversion
        ? Math.min(1, shaped)
        : shaped <= shoulder
          ? shaped
          : 1 - shoulderRoom ** 2 / (shaped - shoulder + shoulderRoom);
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
