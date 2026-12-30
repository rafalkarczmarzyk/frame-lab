import { useCallback, useEffect, useRef, useState } from 'react';
import { formatBytes } from '@/lib/format-bytes';
import { platform } from '@/lib/platform';
import {
  exportNegativeRoll,
  type NegativeRollExportOptions,
  type NegativeRollExportPhoto,
} from './export-negative-roll';

type RollExportStatus =
  | { phase: 'exporting'; done: number; total: number }
  | { phase: 'saving'; label: string };

export function useRollExport(reportError: (message: string) => void) {
  const [batch, setBatch] = useState<RollExportStatus>();
  const pending = useRef<AbortController | null>(null);
  const isExportingRoll = useCallback(() => pending.current !== null, []);
  const cancelRollExport = useCallback(() => pending.current?.abort(), []);
  useEffect(() => cancelRollExport, [cancelRollExport]);

  const exportAll = async (
    items: readonly NegativeRollExportPhoto[],
    options: NegativeRollExportOptions,
  ) => {
    if (pending.current || items.length < 2) return;
    const controller = new AbortController();
    pending.current = controller;
    reportError('');
    const total = items.length;
    const updateProgress = (done: number) =>
      setBatch({ phase: 'exporting', done, total });
    updateProgress(0);
    try {
      const result = await exportNegativeRoll(
        items,
        options,
        controller.signal,
        updateProgress,
      );
      controller.signal.throwIfAborted();
      if (result.blob) {
        setBatch({
          phase: 'saving',
          label: `Saving roll · ${formatBytes(result.blob.size)}…`,
        });
        await platform().saveFile(result.blob, 'framelab-positive-roll.zip');
      }
      if (result.failures.length) reportError(result.failures.join('\n'));
    } catch (cause) {
      if (!controller.signal.aborted)
        reportError(
          cause instanceof Error ? cause.message : 'Could not export the roll.',
        );
    } finally {
      pending.current = null;
      setBatch(undefined);
    }
  };

  return { batch, exportAll, isExportingRoll, cancelRollExport };
}
