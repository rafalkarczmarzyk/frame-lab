import { confirmedRollFrame } from '../roll/confirmed-roll';
import type { AnalogMetadata } from './analog-export-metadata';
import type { FrameCrop } from '../../../../core/src/frame-crop';
import type { TiffCompression } from './export-tiff';
import type { NegativeAdjustments } from '../../../../core/src/color-negative';
import { defaultNegativeAdjustments } from '../../../../core/src/color-negative';
import type { PhotoOrientation } from '../../../../core/src/photo-orientation';
import { StoredZip, uniqueExportName } from '@/lib/stored-zip';
import {
  photoExportName,
  renderPhotoExport,
  type PhotoExportFormat,
} from './export-photo';

export interface NegativeRollExportPhoto {
  id: string;
  file: File;
  resolveSource?: () => Promise<File>;
  orientation?: PhotoOrientation;
}

export interface NegativeRollExportOptions {
  format: PhotoExportFormat;
  quality: number;
  compression: TiffCompression;
  metadataByFrame: ReadonlyMap<string, AnalogMetadata>;
  crops: ReadonlyMap<string, FrameCrop>;
  adjustments: ReadonlyMap<string, NegativeAdjustments>;
}

export async function exportNegativeRoll(
  photos: readonly NegativeRollExportPhoto[],
  options: NegativeRollExportOptions,
  signal: AbortSignal,
  onProgress: (processed: number) => void,
) {
  const zip = new StoredZip();
  const names = new Set<string>();
  const failures: string[] = [];
  let completed = 0;
  for (const [index, photo] of photos.entries()) {
    signal.throwIfAborted();
    const adjustments: NegativeAdjustments =
      options.adjustments.get(photo.id) ?? defaultNegativeAdjustments;
    try {
      const file = photo.resolveSource
        ? await photo.resolveSource()
        : photo.file;
      const blob = await renderPhotoExport({
        file,
        format: options.format,
        quality: options.quality / 100,
        compression: options.compression,
        adjustments,
        orientation: photo.orientation ?? { quarterTurns: 0, mirrored: false },
        crop: options.crops.get(photo.id),
        metadata: options.metadataByFrame.get(photo.id),
        signal,
      });
      signal.throwIfAborted();
      await zip.add(
        uniqueExportName(
          photoExportName(
            photo.file.name,
            options.format,
            !!confirmedRollFrame(file) || !adjustments.bypassInversion,
          ),
          names,
        ),
        blob,
        signal,
      );
      completed++;
    } catch (cause) {
      signal.throwIfAborted();
      failures.push(
        `${photo.file.name}: ${cause instanceof Error ? cause.message : 'Export failed.'}`,
      );
    }
    onProgress(index + 1);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  signal.throwIfAborted();
  return { blob: completed ? zip.finish() : null, failures, completed };
}
