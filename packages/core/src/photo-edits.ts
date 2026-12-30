import { z } from 'zod';
import { jpegPreviewSchema } from './jpeg-preview';
import { colorSettingsSchema } from './color-presets';
import { midtoneGammaRange } from './color-negative';
import { cropOverscan } from './frame-crop';
import { rawBaselineRange } from './raw-preview-match';
import { vignetteRange } from './vignette';
import { autoEnablePhotoModules, photoModules } from './photo-modules';

const unit = z.number().min(0).max(1);
const rgb = z.tuple([z.number(), z.number(), z.number()]);
const point = z.strictObject({ x: unit, y: unit });
// Orientation transforms can introduce rounding error at the selection bounds.
const rectangle = (overscan: number) => {
  const tolerance = 1e-8;
  const edge = z
    .number()
    .min(-overscan - tolerance)
    .max(1 + overscan + tolerance);
  const size = z
    .number()
    .positive()
    .max(1 + 2 * overscan + tolerance);
  return z.strictObject({ x: edge, y: edge, width: size, height: size });
};
const frameCrop = z.strictObject({
  rect: rectangle(cropOverscan),
  angle: z.number(),
});
const analysisArea = frameCrop.extend({ rect: rectangle(0) });
const analysis = z.strictObject({
  base: rgb,
  pivot: z.number(),
  black: z.number(),
  white: z.number(),
});
export const photoAdjustmentsSchema = colorSettingsSchema.extend({
  scanExposureOffset: z.number().min(-4).max(4).optional(),
  positiveBrightness: z.number().min(-4).max(4).optional(),
  rawDecoder: z
    .strictObject({
      matchEmbeddedJpeg: z.boolean().default(false),
      baselineExposure: z
        .number()
        .min(rawBaselineRange.min)
        .max(rawBaselineRange.max),
      matchBrightness: z.boolean().optional(),
      matchContrast: z.boolean().optional(),
      matchColor: z.boolean().optional(),
    })
    .transform(({ matchEmbeddedJpeg, baselineExposure }) => ({
      matchEmbeddedJpeg,
      baselineExposure,
    }))
    .optional(),
  vignette: z
    .strictObject({
      bounds: frameCrop,
      amount: z
        .number()
        .min(vignetteRange.amount.min)
        .max(vignetteRange.amount.max),
      startRadius: z
        .number()
        .min(vignetteRange.radius.min)
        .max(vignetteRange.radius.max),
      fullStrengthRadius: z
        .number()
        .min(vignetteRange.radius.min)
        .max(vignetteRange.radius.max),
    })
    .refine(
      ({ startRadius, fullStrengthRadius }) => fullStrengthRadius > startRadius,
    )
    .optional(),
  filmBasePoint: point.optional(),
  analysisArea: analysisArea.optional(),
  neutralPoints: z.tuple([point, point]).optional(),
  colorSample: z
    .strictObject({ mode: z.enum(['neutral', 'skin-tone']), point })
    .optional(),
  filmBase: rgb.optional(),
  neutralGains: z.tuple([z.number(), z.number()]).optional(),
  neutralAnalysis: analysis
    .extend({ points: z.tuple([point, point]) })
    .optional(),
  areaAnalysis: analysis.extend({ area: analysisArea }).optional(),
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
  version: z.union([z.literal(1), z.literal(2)]),
  previewJpeg: jpegPreviewSchema.optional(),
  previewFit: z.literal('contain').optional(),
  source: z.strictObject({
    name: z.string().min(1),
    fingerprint: z.string().regex(/^[0-9a-f]{64}$/u),
    pathname: z.string().min(1).optional(),
  }),
  edits: z.strictObject({
    process: z.literal('color-negative'),
    disabledModules: z
      .array(z.enum(photoModules))
      .max(photoModules.length)
      .optional(),
    autoEnableModules: z
      .array(z.enum(autoEnablePhotoModules))
      .max(autoEnablePhotoModules.length)
      .optional(),
    adjustments: photoAdjustmentsSchema,
    crop: frameCrop.extend({
      proportion: z.string().regex(/^(?:free|original|[1-9]\d*:[1-9]\d*)$/u),
      swapped: z.boolean(),
    }),
    orientation: z
      .strictObject({
        quarterTurns: z.number().int().min(0).max(3),
        mirrored: z.boolean(),
        flipAxes: z
          .strictObject({ horizontal: z.boolean(), vertical: z.boolean() })
          .optional(),
      })
      .refine(
        ({ mirrored, flipAxes }) =>
          !flipAxes || mirrored === (flipAxes.horizontal !== flipAxes.vertical),
        {
          path: ['flipAxes'],
          message: 'Flip axes do not match the saved orientation.',
        },
      ),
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
  if (
    source.length > photoEditByteLimit ||
    new TextEncoder().encode(source).byteLength > photoEditByteLimit
  )
    throw Error('This FrameLab edit file exceeds 1 MiB.');

  let document: unknown;
  try {
    document = JSON.parse(source);
  } catch (error) {
    throw Error('This FrameLab edit file is not valid JSON.', { cause: error });
  }

  const result = editFileSchema.safeParse(document);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue?.path.map(String).join('.');
    const detail = issue ? ` ${field ? field + ': ' : ''}${issue.message}` : '';
    throw Error(`This FrameLab edit file is invalid or incompatible.${detail}`);
  }
  const { edits } = result.data;
  const { adjustments, samplePoints } = edits;
  const filmBasePoint =
    adjustments.filmBasePoint ?? samplePoints?.['film-base'];
  const area = adjustments.analysisArea ?? adjustments.areaAnalysis?.area;
  const neutralPoints =
    adjustments.neutralPoints ?? adjustments.neutralAnalysis?.points;
  const colorSample =
    adjustments.colorSample ??
    (samplePoints?.neutral
      ? { mode: 'neutral' as const, point: samplePoints.neutral }
      : samplePoints?.['skin-tone']
        ? { mode: 'skin-tone' as const, point: samplePoints['skin-tone'] }
        : undefined);
  edits.adjustments = {
    ...adjustments,
    rawDecoder: adjustments.rawDecoder ?? {
      matchEmbeddedJpeg: false,
      baselineExposure: 0,
    },
    filmBasePoint,
    analysisArea: area,
    neutralPoints,
    colorSample,
    filmBase: undefined,
    areaAnalysis: undefined,
    neutralAnalysis: undefined,
    tonalAnalysis: undefined,
    neutralGains: undefined,
    ...(neutralPoints ? { redRatio: 1, blueRatio: 1 } : {}),
    ...(colorSample ? { temperature: 0, tint: 0 } : {}),
  };
  delete edits.samplePoints;
  return result.data;
}
