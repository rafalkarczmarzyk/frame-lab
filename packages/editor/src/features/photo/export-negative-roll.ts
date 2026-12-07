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
  orientation?: PhotoOrientation;
}

export interface NegativeRollExportOptions {
  format: PhotoExportFormat;
  invert?: boolean;
  invertByFrame?: ReadonlyMap<string, string>;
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
  onProgress: (completed: number, name: string) => void,
) {
  const zip = new StoredZip();
  const names = new Set<string>();
  const failures: string[] = [];
  let completed = 0;
  for (const [index, photo] of photos.entries()) {
    signal.throwIfAborted();
    onProgress(index, photo.file.name);
    const invert = options.invertByFrame
      ? options.invertByFrame.get(photo.id) !== 'none'
      : options.invert;
    const adjustments: NegativeAdjustments =
      options.adjustments.get(photo.id) ?? defaultNegativeAdjustments;
    try {
      const blob = await renderPhotoExport({
        file: photo.file,
        invert,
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
            (invert ?? true) && !adjustments.bypassInversion,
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
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  signal.throwIfAborted();
  return { blob: completed ? zip.finish() : null, failures, completed };
}
