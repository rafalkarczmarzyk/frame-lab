import { useCallback, useEffect, useRef, useState } from 'react';
import { formatBytes } from '@/lib/format-bytes';
import { platform } from '@/lib/platform';
import {
  exportNegativeRoll,
  type NegativeRollExportOptions,
  type NegativeRollExportPhoto,
} from './export-negative-roll';

export function useRollExport(reportError: (message: string) => void) {
  const [batch, setBatch] = useState<string>();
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
    try {
      const result = await exportNegativeRoll(
        items,
        options,
        controller.signal,
        (index) => setBatch(`Exporting ${index + 1} of ${items.length}`),
      );
      controller.signal.throwIfAborted();
      if (result.blob) {
        setBatch(`Saving roll · ${formatBytes(result.blob.size)}…`);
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
