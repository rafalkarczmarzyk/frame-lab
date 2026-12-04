import { z } from 'zod';
import { defaultNegativeAdjustments, inversionRatio } from './color-negative';
import { presetNameLimit } from './presets';

const correction = z.number().min(-100).max(100);

export const colorSettingsSchema = z.strictObject({
  referenceExponent: z.number().min(0.5).max(12),
  redRatio: z
    .number()
    .min(inversionRatio.min)
    .max(inversionRatio.max)
    .default(1),
  blueRatio: z
    .number()
    .min(inversionRatio.min)
    .max(inversionRatio.max)
    .default(1),
  exposure: z.number().min(-4).max(4),
  contrast: correction,
  highlights: correction,
  shadows: correction,
  whites: correction,
  blacks: correction,
  temperature: correction,
  tint: correction,
  shadowTemperature: correction.default(0),
  shadowTint: correction.default(0),
  highlightTemperature: correction.default(0),
  highlightTint: correction.default(0),
  saturation: correction,
});

const colorPresetSchema = z.strictObject({
  id: z
    .string()
    .regex(/^[a-zA-Z0-9-]{1,100}$/u)
    .refine((id) => !id.startsWith('builtin-')),
  name: z.string().trim().min(1).max(presetNameLimit),
  settings: colorSettingsSchema,
});

export type ColorPreset = z.infer<typeof colorPresetSchema>;
export const defaultColorPreset: ColorPreset = {
  id: 'builtin-default',
  name: 'Default',
  settings: defaultNegativeAdjustments,
};

export function parseColorPreset(source: string): ColorPreset {
  const result = colorPresetSchema.safeParse(JSON.parse(source));
  if (!result.success) throw Error('Invalid FrameLab color preset.');
  return result.data;
}
