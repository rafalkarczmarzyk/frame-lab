import { rollColorSchema } from './roll-colors';
import { photoAdjustmentsSchema } from './photo-edits';
import { photoModules } from './photo-modules';
import { z } from 'zod';
import { jpegPreviewSchema } from './jpeg-preview';
import { MAX_FILE_BYTES } from './photo-limits';

const positive = z.number().positive();
const label = z.string().min(1).max(240);
const profileKey = z.strictObject({
  id: label,
  revision: z.number().int().positive(),
});

const profile = profileKey.extend({
  film: label,
  powers: z.tuple([positive.max(4), positive.max(4), positive.max(4)]),
  white: positive.min(0.0001),
  highlightShoulder: z.number().min(0).lt(1).optional(),
  midtonePower: positive.max(4).optional(),
  startingTone: z
    .strictObject({
      percentile: z.number().gt(0).lt(1),
      target: positive,
    })
    .optional(),
});

export const scanSetupSchema = z.strictObject({
  input: z.enum(['raw', 'raster']),
  decodeMode: label,
  exposure: z.strictObject({
    camera: label.optional(),
    lens: label.optional(),
    seconds: positive.optional(),
    iso: positive.optional(),
    aperture: positive.optional(),
  }),
});

const calibration = z.strictObject({
  profile: profileKey,
  base: z.tuple([
    positive.max(65535),
    positive.max(65535),
    positive.max(65535),
  ]),
  reference: scanSetupSchema,
});

export const savedCalibrationSchema = z
  .strictObject({
    id: label,
    name: label,
    profile,
    calibration,
  })
  .refine(
    ({ profile, calibration }) =>
      profile.id === calibration.profile.id &&
      profile.revision === calibration.profile.revision,
  );

const frame = z.strictObject({
  id: label,
  source: z.strictObject({
    name: label,
    relativePath: z.string().min(1).max(2048).optional(),
    localPath: z.string().min(1).max(4096).optional(),
    size: z.number().int().positive().max(MAX_FILE_BYTES),
    lastModified: z.number().int().nonnegative(),
  }),
  scan: scanSetupSchema.optional(),
  adjustments: photoAdjustmentsSchema.optional(),
  disabledModules: z.array(z.enum(photoModules)).optional(),
  orientation: z.strictObject({
    quarterTurns: z.number().int().min(0).max(3),
    mirrored: z.boolean(),
    flipAxes: z
      .strictObject({ horizontal: z.boolean(), vertical: z.boolean() })
      .optional(),
  }),
  crop: z
    .strictObject({
      rect: z.strictObject({
        x: z.number().min(-0.25000001).max(1.25000001),
        y: z.number().min(-0.25000001).max(1.25000001),
        width: positive.max(1.50000001),
        height: positive.max(1.50000001),
      }),
      angle: z.number(),
    })
    .optional(),
  metadata: z
    .strictObject({
      enabled: z.boolean(),
      camera: z.string(),
      lens: z.string(),
      film: z.string(),
      author: z.string(),
      capturedAt: z.string(),
    })
    .optional(),
});

export const rollProjectSchema = z
  .strictObject({
    type: z.literal('framelab-roll'),
    version: z.union([z.literal(1), z.literal(2)]),
    previewFit: z.literal('contain').optional(),
    rollColor: rollColorSchema.optional(),
    previews: z
      .array(z.strictObject({ frameId: label, jpeg: jpegPreviewSchema }))
      .max(10000)
      .optional(),
    id: label,
    name: label,
    profile: profile.optional(),
    calibration: calibration.optional(),
    exposureOffset: z.number().min(-4).max(4).optional(),
    brightness: z.number().min(-4).max(4).optional(),
    startingBrightness: z.number().min(-2).max(2).optional(),
    frames: z.array(frame).max(10000),
  })
  .refine(({ profile, calibration, frames, previews }) => {
    const frameIds = new Set(frames.map(({ id }) => id));
    return (
      (!calibration ||
        (profile?.id === calibration.profile.id &&
          profile.revision === calibration.profile.revision)) &&
      frameIds.size === frames.length &&
      (!previews ||
        (new Set(previews.map(({ frameId }) => frameId)).size ===
          previews.length &&
          previews.every(({ frameId }) => frameIds.has(frameId))))
    );
  });

export type RollProject = z.infer<typeof rollProjectSchema>;
export type RollProjectFrame = z.infer<typeof frame>;
export type SavedCalibration = z.infer<typeof savedCalibrationSchema>;
export const rollProjectExtension = '.framelab-roll.json';
export const legacyRollProjectExtension = '.framelab-roll';

export function isRollProjectName(name: string) {
  const lower = name.toLowerCase();
  return (
    lower.endsWith(rollProjectExtension) ||
    lower.endsWith(legacyRollProjectExtension)
  );
}
export const rollProjectByteLimit = 8 * 1024 * 1024;

export function parseRollProject(source: string): RollProject {
  const result = rollProjectSchema.safeParse(JSON.parse(source));
  if (!result.success)
    throw Error('This FrameLab roll project is invalid or incompatible.');
  return result.data;
}
