import { useCallback, useEffect, useRef } from 'react';

export function usePhotoImportQueue({
  isExportingRoll,
  openFiles,
  cancelImport,
  preloadWorkspace,
}: {
  isExportingRoll: () => boolean;
  openFiles(files: readonly File[], source: 'picker' | 'drop'): Promise<void>;
  cancelImport: () => void;
  preloadWorkspace: () => Promise<unknown>;
}) {
  const importQueue = useRef<
    { files: readonly File[]; source: 'picker' | 'drop' }[]
  >([]);
  const drainingImports = useRef(false);
  const addFiles = useCallback(
    (files: readonly File[], source: 'picker' | 'drop' = 'picker') => {
      if (isExportingRoll()) return;
      void preloadWorkspace().catch(() => {});
      importQueue.current.push({ files, source });
      if (drainingImports.current) return;
      drainingImports.current = true;
      void (async () => {
        try {
          let next = importQueue.current.shift();
          while (next) {
            await openFiles(next.files, next.source);
            next = importQueue.current.shift();
          }
        } finally {
          drainingImports.current = false;
        }
      })();
    },
    [isExportingRoll, openFiles, preloadWorkspace],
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
  return { addFiles, stopImport };
}
