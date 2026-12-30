import { originalOrientation } from '../../../../core/src/photo-orientation';
import { enabledAdjustments } from '../../../../core/src/photo-modules';
import { readRawEmbeddedPreview } from '../photo/raw-embedded-preview';
import { defaultRawDecoder } from '../../../../core/src/raw-preview-match';
import type {
  FilmCalibration,
  FilmProfile,
  ScanSetup,
} from '../../../../core/src/roll-development';
import { scanSetupSchema } from '../../../../core/src/roll-project';
import { platform, type RollSource } from '@/lib/platform';
import { defaultNegativeAdjustments } from '../../../../core/src/color-negative';
import {
  renderPhotoExport,
  type PhotoExportFormat,
} from '../photo/export-photo';
import type {
  RollProject,
  RollProjectFrame,
} from '../../../../core/src/roll-project';
import type { ConfirmedFrame } from './confirmed-roll';
import { validateFileSize } from '../photo/limits';
import { isRawSource, markRawSource } from '../photo/load-photo';
import { imageType } from '../photo/metadata';
import type { FilmBaseRequest } from './film-base.worker';

export const rollRawMode = 'libraw-linear-camera-unity-v1';
const setups = new WeakMap<File, Promise<ScanSetup>>();

export function readRollSource(source: RollSource): Promise<File> {
  return source instanceof File ? Promise.resolve(source) : source.read();
}

export function inspectScan(file: File) {
  const cached = setups.get(file);
  if (cached) return cached;
  const setup = (async (): Promise<ScanSetup> => {
    validateFileSize(file.size);
    if (imageType(new Uint8Array(await file.slice(0, 16).arrayBuffer())))
      return {
        input: 'raster',
        decodeMode: 'linear-srgb-raster-v1',
        exposure: {},
      };
    const identify = platform().identifyRaw;
    if (!identify)
      throw Error('RAW decoding is unavailable. Choose a JPEG or PNG scan.');
    const info = await identify(await file.arrayBuffer());
    if (!info) throw Error('FrameLab could not identify this RAW scan.');
    markRawSource(file);
    return scanSetupSchema.parse({
      input: 'raw',
      decodeMode: rollRawMode,
      exposure: info.exposure ?? {},
    });
  })();
  setups.set(file, setup);
  void setup.catch(() => setups.delete(file));
  return setup;
}

export function combinedBrightness(project: RollProject) {
  return (project.startingBrightness ?? 0) + (project.brightness ?? 0);
}

export async function prepareRollFrame(
  project: RollProject,
  frame: RollProjectFrame,
  file: File,
): Promise<ConfirmedFrame> {
  const { profile, calibration } = project;
  if (!profile || !calibration)
    throw Error('Choose a film profile and calibration before adding scans.');
  const scan = frame.scan ?? (await inspectScan(file));
  if (scan.input === 'raw') markRawSource(file);
  return {
    frame: { ...frame, scan },
    conversion: {
      profile,
      calibration,
      scan,
      exposureOffset: project.exposureOffset,
      brightness: combinedBrightness(project),
    },
  };
}

export async function rollSourceInput(
  file: File,
  full: boolean,
  signal: AbortSignal,
) {
  const scan = await inspectScan(file);
  signal.throwIfAborted();
  if (!isRawSource(file)) return { file, scan };
  const decode = full
    ? platform().decodeRawPhotoLinearFull
    : platform().decodeRawPhotoLinear;
  if (!decode) throw Error('Linear RAW decoding is unavailable.');
  return { ppm: await decode(await file.arrayBuffer(), signal, true), scan };
}

export async function measureFrameHighlight(
  file: File,
  profile: FilmProfile,
  calibration: FilmCalibration,
  signal: AbortSignal,
) {
  const input = await rollSourceInput(file, false, signal);
  signal.throwIfAborted();
  const worker = new Worker(new URL('./film-base.worker.ts', import.meta.url), {
    type: 'module',
  });
  let abort: (() => void) | undefined;
  try {
    return await new Promise<number | undefined>((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
      worker.onmessage = ({
        data,
      }: MessageEvent<{ highlight?: number; error?: string }>) =>
        data.error ? reject(Error(data.error)) : resolve(data.highlight);
      worker.onerror = () => reject(Error('Could not measure the scan.'));
      worker.postMessage(
        {
          ...input,
          type: 'measure-highlight',
          profile,
          calibration,
        } satisfies FilmBaseRequest,
        input.ppm ? [input.ppm] : [],
      );
    });
  } finally {
    if (abort) signal.removeEventListener('abort', abort);
    worker.terminate();
  }
}

export async function renderRollPhoto(
  file: File,
  frame: RollProjectFrame,
  project: Pick<
    RollProject,
    'profile' | 'calibration' | 'exposureOffset' | 'brightness'
  >,
  format: PhotoExportFormat,
  signal: AbortSignal,
  preview?: number,
) {
  if (!project.profile || !project.calibration)
    throw Error('Choose a film calibration first.');
  const detected = await inspectScan(file);
  if (
    frame.scan &&
    (frame.scan.input !== detected.input ||
      frame.scan.decodeMode !== detected.decodeMode)
  )
    throw Error('This source differs from the saved scan. Locate it again.');
  const scan = frame.scan ?? detected;
  return renderPhotoExport({
    file,
    format,
    signal,
    preview,
    quality: 0.94,
    compression: 'zip',
    orientation: frame.disabledModules?.includes('orientation')
      ? originalOrientation
      : frame.orientation,
    crop: frame.disabledModules?.includes('crop') ? undefined : frame.crop,
    metadata: preview
      ? undefined
      : (frame.metadata ?? {
          enabled: true,
          film: project.profile.film,
          camera: '',
          lens: '',
          author: '',
          capturedAt: '',
        }),
    adjustments: enabledAdjustments(frame.adjustments, frame.disabledModules),
    roll: {
      profile: project.profile,
      calibration: project.calibration,
      scan,
      exposureOffset: project.exposureOffset,
      brightness: project.brightness,
    },
  });
}

export async function renderScanThumbnail(
  file: File,
  frame: RollProjectFrame,
  signal: AbortSignal,
) {
  const scan = await inspectScan(file);
  signal.throwIfAborted();
  const embedded =
    scan.input === 'raw'
      ? await readRawEmbeddedPreview(file).catch(() => undefined)
      : undefined;
  signal.throwIfAborted();
  return renderPhotoExport({
    file: embedded?.image ?? file,
    format: 'jpg',
    quality: 0.85,
    compression: 'none',
    orientation: frame.orientation,
    crop: frame.crop,
    preview: 540,
    signal,
    adjustments: {
      ...defaultNegativeAdjustments,
      bypassInversion: true,
      rawDecoder: { ...defaultRawDecoder, matchEmbeddedJpeg: false },
    },
  });
}
