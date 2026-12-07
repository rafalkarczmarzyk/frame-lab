import { isRawSource } from './load-photo';
import type { AnalogMetadata } from './analog-export-metadata';
import type { FrameCrop } from '../../../../core/src/frame-crop';
import type { TiffCompression } from './export-tiff';
import {
  adjustmentAnalysis,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import type { PhotoOrientation } from '../../../../core/src/photo-orientation';
import { platform } from '@/lib/platform';

export type PhotoExportFormat = 'tiff' | 'png' | 'jpg';

export interface PhotoExportRequest {
  file: File;
  format: PhotoExportFormat;
  quality: number;
  compression: TiffCompression;
  adjustments: NegativeAdjustments;
  invert?: boolean;
  orientation: PhotoOrientation;
  crop?: FrameCrop;
  metadata?: AnalogMetadata;
  signal: AbortSignal;
}

export function photoExportName(
  name: string,
  format: PhotoExportFormat,
  invert = true,
) {
  const extension = format === 'tiff' ? 'tif' : format;
  const stem = name.replace(/\.[^.]+$/u, '') || 'FrameLab';
  return `${stem}${invert ? '-positive' : '-scan'}.${extension}`;
}

let rawExportQueue = Promise.resolve();

export async function renderPhotoExport({
  file,
  format,
  quality,
  compression,
  adjustments,
  invert = true,
  orientation,
  crop,
  metadata,
  signal,
}: PhotoExportRequest): Promise<Blob> {
  signal.throwIfAborted();
  let linearPpm: ArrayBuffer | undefined;
  let previewPpm: ArrayBuffer | undefined;
  if (isRawSource(file)) {
    const decode = platform().decodeRawPhotoLinearFull;
    if (!decode) throw Error('Full-resolution RAW decoding is unavailable.');
    const pending = rawExportQueue.then(async () => {
      signal.throwIfAborted();
      const bytes = await file.arrayBuffer();
      signal.throwIfAborted();
      const needAuto =
        invert &&
        !adjustments.bypassInversion &&
        !adjustmentAnalysis(adjustments);
      const previewDecode = platform().decodeRawPhotoLinear;
      if (needAuto && !previewDecode)
        throw Error('Linear RAW decoding is unavailable.');
      const preview = needAuto
        ? await previewDecode!(bytes, signal)
        : undefined;
      signal.throwIfAborted();
      return { preview, full: await decode(bytes, signal) };
    });
    rawExportQueue = pending.then(
      () => {},
      () => {},
    );
    const decoded = await pending;
    linearPpm = decoded.full;
    previewPpm = decoded.preview;
    signal.throwIfAborted();
  }
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./export.worker.ts', import.meta.url), {
      type: 'module',
    });
    const cleanup = () => {
      worker.terminate();
      signal.removeEventListener('abort', abort);
    };
    const abort = () => {
      cleanup();
      reject(new DOMException('Export cancelled.', 'AbortError'));
    };
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({
      data,
    }: MessageEvent<{ blob?: Blob; error?: string }>) => {
      cleanup();
      if (data.error) reject(Error(data.error));
      else if (data.blob) resolve(data.blob);
      else reject(Error('The export worker returned no image.'));
    };
    worker.onerror = () => {
      cleanup();
      reject(Error('Could not render the full-resolution photo.'));
    };
    const input = {
      ...(linearPpm ? { linearPpm } : { file }),
      previewPpm,
      format,
      quality,
      compression,
      adjustments,
      invert,
      orientation,
      crop,
      metadata,
    };
    const transfer = [linearPpm, previewPpm].filter((ppm) => ppm !== undefined);
    worker.postMessage(input, transfer);
  });
}
