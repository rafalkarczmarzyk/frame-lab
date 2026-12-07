import {
  defaultNegativeAdjustments,
  type NegativeAdjustments,
} from './color-negative';

export const photoModules = [
  'inversion',
  'orientation',
  'crop',
  'input-levels',
  'vignette',
  'color',
  'color-by-tone',
  'tone',
] as const;

export type PhotoModule = (typeof photoModules)[number];

export const autoEnablePhotoModules = [...photoModules, 'metadata'] as const;
export type AutoEnablePhotoModule = (typeof autoEnablePhotoModules)[number];

const neutralSettings = {
  inversion: { bypassInversion: true, neutralGains: undefined },
  'input-levels': {
    blackPoint: undefined,
    whitePoint: undefined,
    midtoneGamma: undefined,
  },
  vignette: { vignette: undefined },
  color: { temperature: 0, tint: 0, saturation: 0, colorSample: undefined },
  'color-by-tone': {
    shadowTemperature: 0,
    shadowTint: 0,
    highlightTemperature: 0,
    highlightTint: 0,
  },
  tone: {
    exposure: 0,
    contrast: 0,
    highlights: 0,
    shadows: 0,
    whites: 0,
    blacks: 0,
  },
} satisfies Partial<Record<PhotoModule, Partial<NegativeAdjustments>>>;

export function enabledAdjustments(
  adjustments: NegativeAdjustments = defaultNegativeAdjustments,
  disabledModules?: readonly PhotoModule[],
): NegativeAdjustments {
  const overrides = disabledModules?.flatMap((id) =>
    id === 'orientation' || id === 'crop' ? [] : [neutralSettings[id]],
  );
  return overrides?.length
    ? Object.assign({}, adjustments, ...overrides)
    : adjustments;
}
