import { confirmedRollFrame } from '../roll/confirmed-roll';
import { useEffect, useRef, useState } from 'react';
import { platform } from '@/lib/platform';
import {
  readExportQuality,
  storeExportQuality,
} from '@/lib/export-preferences';
import {
  photoExportName,
  renderPhotoExport,
  type PhotoExportFormat,
  type PhotoExportRequest,
} from './export-photo';
import type { TiffCompression } from './export-tiff';

type FrameExport = Pick<
  PhotoExportRequest,
  'file' | 'adjustments' | 'orientation' | 'crop' | 'metadata'
>;

export function usePhotoExport(
  batchBusy: boolean,
  loading: boolean,
  onError?: (message: string) => void,
) {
  const [format, setFormat] = useState<PhotoExportFormat>('jpg');
  const [jpegQuality, setJpegQuality] = useState(readExportQuality);
  const [tiffCompression, setTiffCompression] =
    useState<TiffCompression>('zip');
  const [singleExporting, setSingleExporting] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const exporting = singleExporting || batchBusy;

  useEffect(() => storeExportQuality(jpegQuality), [jpegQuality]);
  useEffect(() => () => pending.current?.abort(), []);

  const exportCurrent = async (frame: FrameExport) => {
    if (pending.current || exporting || loading) return;
    const controller = new AbortController();
    const { signal } = controller;
    pending.current = controller;
    setSingleExporting(true);
    try {
      const blob = await renderPhotoExport({
        ...frame,
        format,
        signal,
        quality: format === 'jpg' ? jpegQuality / 100 : 1,
        compression: format === 'tiff' ? tiffCompression : 'none',
      });
      signal.throwIfAborted();
      await platform().saveFile(
        blob,
        photoExportName(
          frame.file.name,
          format,
          !!confirmedRollFrame(frame.file) ||
            !frame.adjustments.bypassInversion,
        ),
      );
    } catch (cause) {
      if (!signal.aborted)
        onError?.(
          `${frame.file.name}: ${cause instanceof Error ? cause.message : 'Could not export photo.'}`,
        );
    } finally {
      pending.current = null;
      if (!signal.aborted) setSingleExporting(false);
    }
  };

  return {
    format,
    setFormat,
    jpegQuality,
    setJpegQuality,
    tiffCompression,
    setTiffCompression,
    exporting,
    exportCurrent,
  };
}
