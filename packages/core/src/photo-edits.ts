import { z } from 'zod';
import { colorSettingsSchema } from './color-presets';
import { midtoneGammaRange } from './color-negative';

const unit = z.number().min(0).max(1);
const rgb = z.tuple([z.number(), z.number(), z.number()]);
const point = z.strictObject({ x: unit, y: unit });
const rect = point.extend({
  width: unit.refine((value) => value > 0),
  height: unit.refine((value) => value > 0),
});
const frameCrop = z.strictObject({ rect, angle: z.number() });
const analysis = z.strictObject({
  base: rgb,
  pivot: z.number(),
  black: z.number(),
  white: z.number(),
});
const adjustments = colorSettingsSchema.extend({
  filmBase: rgb.optional(),
  neutralGains: z.tuple([z.number(), z.number()]).optional(),
  neutralAnalysis: analysis
    .extend({ points: z.tuple([point, point]) })
    .optional(),
  areaAnalysis: analysis.extend({ area: frameCrop }).optional(),
  tonalAnalysis: analysis.optional(),
  blackPoint: z.number().min(0).optional(),
  whitePoint: z.number().min(0).optional(),
  midtoneGamma: z
    .number()
    .min(midtoneGammaRange.min)
    .max(midtoneGammaRange.max)
    .optional(),
});

const editFileSchema = z.strictObject({
  version: z.literal(1),
  source: z.strictObject({
    name: z.string().min(1),
    fingerprint: z.string().regex(/^[0-9a-f]{64}$/u),
    pathname: z.string().min(1).optional(),
  }),
  edits: z.strictObject({
    process: z.enum(['color-negative', 'none']),
    adjustments,
    crop: frameCrop.extend({
      proportion: z.string().regex(/^(?:free|original|[1-9]\d*:[1-9]\d*)$/u),
      swapped: z.boolean(),
    }),
    orientation: z.strictObject({
      quarterTurns: z.number().int().min(0).max(3),
      mirrored: z.boolean(),
    }),
    metadata: z.strictObject({
      enabled: z.boolean(),
      camera: z.string(),
      lens: z.string(),
      film: z.string(),
      author: z.string(),
      capturedAt: z.string(),
    }),
    samplePoints: z
      .strictObject({
        'film-base': point.optional(),
        neutral: point.optional(),
        'skin-tone': point.optional(),
      })
      .optional(),
  }),
});

export type PhotoEditFile = z.infer<typeof editFileSchema>;
export const photoEditExtension = '.framelab';
export const photoEditByteLimit = 1024 * 1024;

export function parsePhotoEditFile(source: string): PhotoEditFile {
  try {
    if (new TextEncoder().encode(source).byteLength > photoEditByteLimit)
      throw Error();
    return editFileSchema.parse(JSON.parse(source));
  } catch {
    throw Error('This FrameLab edit file is invalid or incompatible.');
  }
}
