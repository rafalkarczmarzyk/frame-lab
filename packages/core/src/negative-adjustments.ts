import type { FrameCrop } from './frame-crop';
import {
  type RawDecoderSettings,
  type RawPreviewMatch,
} from './raw-preview-match';
import { type VignetteCorrection } from './vignette';

export const inversionRatio = { min: 0.25, max: 4, step: 0.01 };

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
    scanExposureOffset?: number;
    positiveBrightness?: number;
    rawDecoder?: RawDecoderSettings;
    rawMatch?: RawPreviewMatch;
  };

export type NeutralPoint = { x: number; y: number };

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

export type ColorPickerMode = 'neutral' | 'skin-tone';
