import { useCallback, useEffect, useRef } from 'react';
import { platform } from '@/lib/platform';
import type { usePhotoSession } from './use-photo-session';

export function usePhotoImportQueue({
  isExportingRoll,
  isWeb,
  openFiles,
  rememberRecent,
  setError,
  cancelImport,
  preloadWorkspace,
}: {
  isExportingRoll: () => boolean;
  isWeb: boolean;
  openFiles: ReturnType<typeof usePhotoSession>['openFiles'];
  rememberRecent: (identity: string, file: File) => void;
  setError: (message: string) => void;
  cancelImport: () => void;
  preloadWorkspace: () => Promise<unknown>;
}) {
  const importQueue = useRef<
    (
      | { files: readonly File[]; source: 'picker' | 'drop' }
      | { read: () => Promise<File>; source: 'recent' }
    )[]
  >([]);
  const drainingImports = useRef(false);
  const queueImport = useCallback(
    (request: (typeof importQueue.current)[number]) => {
      if (isExportingRoll()) return;
      void preloadWorkspace().catch(() => {});
      importQueue.current.push(request);
      if (drainingImports.current) return;
      drainingImports.current = true;
      void (async () => {
        try {
          while (importQueue.current.length) {
            const next = importQueue.current.shift();
            if (!next) break;
            if (next.source !== 'recent') {
              await openFiles(
                next.files,
                next.source,
                isWeb ? rememberRecent : undefined,
              );
              continue;
            }
            const queue = importQueue.current;
            try {
              const file = await next.read();
              if (queue === importQueue.current)
                await openFiles(
                  [file],
                  next.source,
                  isWeb ? rememberRecent : undefined,
                );
            } catch (error) {
              if (queue === importQueue.current)
                setError(
                  error instanceof Error
                    ? error.message
                    : 'Could not open the recent photo.',
                );
            }
          }
        } finally {
          drainingImports.current = false;
        }
      })();
    },
    [
      isExportingRoll,
      isWeb,
      openFiles,
      rememberRecent,
      setError,
      preloadWorkspace,
    ],
  );
  const addFiles = useCallback(
    (files: readonly File[], source: 'picker' | 'drop' = 'picker') =>
      queueImport({ files, source }),
    [queueImport],
  );
  useEffect(
    () =>
      platform().onRecentPhoto?.((read) =>
        queueImport({ read, source: 'recent' }),
      ),
    [queueImport],
  );
  useEffect(
    () => () => {
      importQueue.current = [];
    },
    [],
  );
  const stopImport = () => {
    importQueue.current = [];
    cancelImport();
  };
  return { queueImport, addFiles, stopImport };
}
