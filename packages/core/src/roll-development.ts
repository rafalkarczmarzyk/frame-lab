import { resolvePhotoSamples } from './negative-samples';
import {
  defaultNegativeAdjustments,
  type NeutralPoint,
  type NegativeAdjustments,
} from './negative-adjustments';
import { percentile, sampleFilmBase } from './negative-calibration';
import { channelPowers, invertChannel } from './negative-inversion';
import { renderColorNegative, renderColorNegative16 } from './negative-render';

type ChannelValues = [number, number, number];
type ScanPixels = Parameters<typeof sampleFilmBase>[0];

export type ScanExposure = {
  camera?: string;
  lens?: string;
  seconds?: number;
  iso?: number;
  aperture?: number;
};

export type ScanSetup = {
  input: 'raw' | 'raster';
  decodeMode: string;
  exposure: ScanExposure;
};

export type FilmProfile = {
  id: string;
  revision: number;
  film: string;
  powers: ChannelValues;
  white: number;
  highlightShoulder?: number;
  midtonePower?: number;
  startingTone?: { percentile: number; target: number };
};

// Starting parameters for evaluation on real scans. A measured base is required.
export const colorPlus200Candidate: FilmProfile = {
  id: 'kodak-colorplus-200',
  revision: 1,
  film: 'Kodak ColorPlus 200',
  powers: [channelPowers[0]!, channelPowers[1]!, channelPowers[2]!],
  white: 4,
  highlightShoulder: 0.7,
  midtonePower: 1.5,
  startingTone: { percentile: 0.95, target: 0.9 },
};

export type FilmCalibration = {
  profile: Pick<FilmProfile, 'id' | 'revision'>;
  base: ChannelValues;
  reference: ScanSetup;
};

// Median of the central 10% of the unclipped IMG_7377 mask scan.
export const colorPlus200EosRpCalibration: FilmCalibration = {
  profile: {
    id: colorPlus200Candidate.id,
    revision: colorPlus200Candidate.revision,
  },
  base: [10066, 11619, 4668],
  reference: {
    input: 'raw',
    decodeMode: 'libraw-linear-camera-unity-v1',
    exposure: {
      camera: 'EOS RP',
      lens: 'RF100mm F2.8 L MACRO IS USM',
      iso: 100,
      aperture: 8,
      seconds: 1 / 100,
    },
  },
};

export type RollConversion = {
  profile: FilmProfile;
  calibration: FilmCalibration;
  scan: ScanSetup;
  exposureOffset?: number;
  brightness?: number;
};

function positiveNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0)
    return value;
}

export function calibrateFilm(
  scan: ScanPixels,
  point: NeutralPoint,
  profile: FilmProfile,
  { input, decodeMode, exposure }: ScanSetup,
): FilmCalibration | undefined {
  const base = sampleFilmBase(scan, point);
  if (base) {
    const { id, revision } = profile;
    return {
      profile: { id, revision },
      base: [...base],
      reference: { input, decodeMode, exposure: { ...exposure } },
    };
  }
}

export function scanExposureCompensation(
  reference: ScanSetup,
  scan: ScanSetup,
) {
  const before = reference.exposure;
  const after = scan.exposure;
  const changed = (a: string | number | undefined, b: typeof a) =>
    a !== undefined && b !== undefined && a !== b;
  if (
    reference.input !== scan.input ||
    reference.decodeMode !== scan.decodeMode ||
    changed(before.camera, after.camera) ||
    changed(before.lens, after.lens) ||
    changed(before.iso, after.iso) ||
    changed(before.aperture, after.aperture)
  )
    return { status: 'incompatible' } as const;
  if (scan.input === 'raster')
    return { status: 'raster', multiplier: 1 } as const;

  const referenceSeconds = positiveNumber(before.seconds);
  const scanSeconds = positiveNumber(after.seconds);
  if (
    !before.camera ||
    !after.camera ||
    !positiveNumber(before.iso) ||
    !positiveNumber(after.iso) ||
    !positiveNumber(before.aperture) ||
    !positiveNumber(after.aperture) ||
    !referenceSeconds ||
    !scanSeconds
  )
    return { status: 'missing-exif', multiplier: 1 } as const;
  const multiplier = positiveNumber(referenceSeconds / scanSeconds);
  return multiplier === undefined
    ? ({ status: 'missing-exif', multiplier: 1 } as const)
    : ({ status: 'applied', multiplier } as const);
}

export function prepareRollFrame(
  scan: ScanPixels & ScanSetup,
  profile: FilmProfile,
  calibration: FilmCalibration,
  exposureOffset = 0,
  brightness = 0,
) {
  if (
    profile.id !== calibration.profile.id ||
    profile.revision !== calibration.profile.revision
  )
    throw Error(
      'The film calibration belongs to a different profile revision.',
    );
  const exposure = scanExposureCompensation(calibration.reference, scan);
  if (exposure.status === 'incompatible') return { exposure } as const;
  const { base } = calibration;
  const multiplier = exposure.multiplier * 2 ** -exposureOffset;
  const curves = profile.powers.map((power, channel) =>
    Float32Array.from({ length: 65_536 }, (_, value) =>
      invertChannel(value * multiplier, base[channel]!, power),
    ),
  );
  return {
    exposure,
    frame: {
      rgb: scan.rgb,
      width: scan.width,
      height: scan.height,
      alpha: scan.alpha,
      filmBase: base,
      curves,
      pivot: 1,
      black: 0,
      white: profile.white,
      highlightShoulder: profile.highlightShoulder,
      midtonePower:
        profile.midtonePower ?? colorPlusDefaults(profile)?.midtonePower,
      brightness,
    },
  };
}

type RollFrame = NonNullable<ReturnType<typeof prepareRollFrame>['frame']>;

function colorPlusDefaults(profile: FilmProfile) {
  if (
    profile.id === colorPlus200Candidate.id &&
    profile.revision === colorPlus200Candidate.revision
  )
    return colorPlus200Candidate;
}

export function startingTone(profile: FilmProfile) {
  return profile.startingTone ?? colorPlusDefaults(profile)?.startingTone;
}

export function measureRollHighlight(
  scan: ScanPixels & ScanSetup,
  profile: FilmProfile,
  calibration: FilmCalibration,
) {
  const tone = startingTone(profile);
  const { frame } = prepareRollFrame(scan, profile, calibration);
  if (!tone || !frame) return;
  const { rgb, alpha, width, height, curves } = frame;
  const [red, green, blue] = curves;
  const samples: number[] = [];
  const step = Math.max(1, Math.ceil(Math.sqrt((width * height) / 16000)));
  for (let y = Math.floor(height * 0.1); y < height * 0.9; y += step) {
    for (let x = Math.floor(width * 0.1); x < width * 0.9; x += step) {
      const pixel = y * width + x;
      if (alpha && alpha[pixel] !== 255) continue;
      const i = pixel * 3;
      const r = rgb[i]!,
        g = rgb[i + 1]!,
        b = rgb[i + 2]!;
      if (Math.min(r, g, b) === 0 || Math.max(r, g, b) === 65535) continue;
      const light =
        0.2126 * red![r]! + 0.7152 * green![g]! + 0.0722 * blue![b]!;
      if (light > 0) samples.push(light);
    }
  }
  if (samples.length < 16) return;
  const highlight = percentile(samples, tone.percentile, 0);
  return highlight > 0 ? highlight : undefined;
}

export function startingRollBrightness(
  profile: FilmProfile,
  highlights: number[],
) {
  const tone = startingTone(profile);
  if (!tone || !highlights.length) return;
  const lowerMiddle = percentile(highlights, 0.5, 0);
  const typicalHighlight =
    (lowerMiddle + highlights[Math.floor(highlights.length / 2)]!) / 2;
  return Math.max(
    -2,
    Math.min(2, Math.log2((profile.white * tone.target) / typicalHighlight)),
  );
}

export function renderRollPreview(frame: RollFrame, step = 1) {
  return renderColorNegative(frame, defaultNegativeAdjustments, step);
}

export function renderRollExport(frame: RollFrame) {
  return renderColorNegative16(frame, defaultNegativeAdjustments);
}

export function resolveRollPhotoEdits(
  frame: RollFrame,
  adjustments: NegativeAdjustments,
) {
  return resolvePhotoSamples(frame, {
    ...adjustments,
    bypassInversion: false,
    exposure: adjustments.exposure + (adjustments.positiveBrightness ?? 0),
    filmBase: undefined,
    filmBasePoint: undefined,
    analysisArea: undefined,
    neutralPoints: undefined,
    neutralGains: undefined,
    automaticAnalysis: undefined,
    areaAnalysis: undefined,
    neutralAnalysis: undefined,
    tonalAnalysis: undefined,
    referenceExponent: 1,
    redRatio: 1,
    blueRatio: 1,
  });
}
