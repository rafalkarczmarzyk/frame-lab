import { formatBytes } from '@/lib/format-bytes';
import {
  exportNegativeRoll,
  type NegativeRollExportOptions,
} from '@/features/photo/export-negative-roll';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Download, TriangleAlert } from 'lucide-react';
import { AppHeader } from '@/components/layout/app-header';
import {
  AppNotification,
  AppNotificationStack,
} from '@/components/ui/app-notification';
import { Button } from '@/components/ui/button';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { FilmRoll } from '@/components/ui/film-roll';
import { EmptyWorkspace } from '@/features/photo/empty-workspace';
import { platform } from '@/lib/platform';
import { PresetToolbar } from '@/features/presets/preset-toolbar';
import { defaultColorPreset } from '../../core/src/color-presets';
import { PhotoActions } from '@/features/photo/photo-actions';
import { useFrameEdits } from '@/features/photo/use-frame-edits';
import { usePhotoSession } from '@/features/photo/use-photo-session';

const loadWorkspace = () => import('@/features/photo/negative-workspace');
const NegativeWorkspace = lazy(() =>
  loadWorkspace().then(({ NegativeWorkspace }) => ({
    default: NegativeWorkspace,
  })),
);

export default function App() {
  const [presetToolbarHost, setPresetToolbarHost] =
    useState<HTMLDivElement | null>(null);
  const [historyHost, setHistoryHost] = useState<HTMLDivElement | null>(null);
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pendingDisposeRoll, setPendingDisposeRoll] = useState(false);
  const [batch, setBatch] = useState<string>();
  const batchAbort = useRef<AbortController | null>(null);
  const {
    session,
    photo,
    progress,
    previewLoading,
    error,
    setError,
    openFiles,
    selectPhoto,
    closePhoto,
    disposeRoll,
    cancelImport,
    previewReady,
    requestPhotoDetail,
    detailLoading,
  } = usePhotoSession();
  const viewKeys = useMemo(
    () => session.items.map(({ id }) => id),
    [session.items],
  );
  const initialEdits = useMemo(
    () =>
      new Map(
        session.items.flatMap(({ id, savedEdits }) =>
          savedEdits ? [[id, savedEdits] as const] : [],
        ),
      ),
    [session.items],
  );
  const edits = useFrameEdits(
    session.activeId ?? 'empty',
    viewKeys,
    initialEdits,
  );
  const [closeId, setCloseId] = useState<string>();
  const requestClose = (id = session.activeId) => {
    if (!id) return;
    if (edits.dirtyIds.has(id)) setCloseId(id);
    else closePhoto(id);
  };
  const exportPhotos = useMemo(
    () =>
      session.items.map((item) => ({
        ...item,
        orientation: edits.orientations.get(item.id),
      })),
    [session.items, edits.orientations],
  );
  const activeFrame = session.items.find(({ id }) => id === session.activeId);
  const loading = !!progress;
  const input = useRef<HTMLInputElement>(null);
  const importQueue = useRef<File[][]>([]);
  const drainingImports = useRef(false);
  const addFiles = useCallback(
    (files: readonly File[]) => {
      if (batchAbort.current) return;
      void loadWorkspace().catch(() => {});
      importQueue.current.push([...files]);
      if (drainingImports.current) return;
      drainingImports.current = true;
      void (async () => {
        try {
          while (importQueue.current.length) {
            const next = importQueue.current.shift();
            if (next) await openFiles(next);
          }
        } finally {
          drainingImports.current = false;
        }
      })();
    },
    [openFiles],
  );
  useEffect(
    () => () => {
      importQueue.current = [];
      batchAbort.current?.abort();
    },
    [],
  );
  const stopImport = () => {
    importQueue.current = [];
    cancelImport();
  };
  const exportAll = async (options: NegativeRollExportOptions) => {
    if (batchAbort.current || loading || session.items.length < 2) return;
    const items = exportPhotos;
    const controller = new AbortController();
    batchAbort.current = controller;
    setError('');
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
      if (result.failures.length) setError(result.failures.join('\n'));
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : 'Could not export the roll.',
        );
    } finally {
      batchAbort.current = null;
      setBatch(undefined);
    }
  };

  useEffect(() => {
    const isFileDrag = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const overCanvas = (target: EventTarget | null) =>
      target instanceof Element && !!target.closest('[data-photo-canvas]');
    const enter = (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      setIsDragging(overCanvas(event.target));
    };
    const over = (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      // Prevent native navigation even outside the accepted drop area.
      event.preventDefault();
      const accepted = overCanvas(event.target);
      if (event.dataTransfer)
        event.dataTransfer.dropEffect = accepted ? 'copy' : 'none';
      setIsDragging(accepted);
      if (!accepted) event.stopPropagation();
    };
    const leave = (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      const destination =
        event.relatedTarget ??
        document.elementFromPoint(event.clientX, event.clientY);
      setIsDragging(overCanvas(destination));
    };
    const reset = () => setIsDragging(false);
    const drop = (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      reset();
      if (!overCanvas(event.target)) {
        event.stopPropagation();
        return;
      }
      const files = event.dataTransfer?.files;
      if (files?.length) addFiles(Array.from(files));
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') reset();
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over, true);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop, true);
    window.addEventListener('dragend', reset);
    window.addEventListener('blur', reset);
    window.addEventListener('keydown', keydown);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over, true);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop, true);
      window.removeEventListener('dragend', reset);
      window.removeEventListener('blur', reset);
      window.removeEventListener('keydown', keydown);
    };
  }, [addFiles]);

  const loadingLabel =
    batch ??
    (progress && progress.total > 1
      ? `Adding photos · ${progress.done} of ${progress.total}`
      : previewLoading || progress
        ? 'Preparing preview…'
        : undefined);
  const canvasProps = {
    loadingLabel,
    onCancelLoading: batch
      ? () => batchAbort.current?.abort()
      : progress || previewLoading
        ? stopImport
        : undefined,
    draggingPhoto: isDragging,
  };

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-app-base text-content-primary">
      {closeId && (
        <ConfirmationDialog
          title="Discard unsaved edits?"
          description={
            session.items.find(({ id }) => id === closeId)?.photo.name
          }
          confirmLabel="Discard changes"
          onCancel={() => setCloseId(undefined)}
          onConfirm={() => {
            closePhoto(closeId);
            setCloseId(undefined);
          }}
        />
      )}
      {pendingDisposeRoll && (
        <ConfirmationDialog
          title="Dispose roll?"
          description={`Close all ${session.items.length} photos in this session?`}
          confirmLabel="Dispose roll"
          onCancel={() => setPendingDisposeRoll(false)}
          onConfirm={() => {
            disposeRoll();
            setPendingDisposeRoll(false);
          }}
        />
      )}
      <AppHeader
        zoomAction={<div ref={setZoomHost} />}
        historyAction={<div ref={setHistoryHost} />}
        photoAction={
          <PhotoActions
            hasPhoto={session.items.length > 0}
            loading={loading || !!batch}
            onOpen={() => input.current?.click()}
            onClose={() => requestClose()}
            photoCount={session.items.length}
            onDisposeRoll={() => setPendingDisposeRoll(true)}
          />
        }
        presetAction={
          <div
            id="preset-actions"
            ref={setPresetToolbarHost}
            className="min-w-0 shrink [&:has(>[data-preset-live])>.preset-placeholder]:hidden"
          >
            <div className="preset-placeholder" aria-hidden="true" inert>
              <PresetToolbar
                subject="color settings"
                selected={defaultColorPreset.id}
                options={[
                  {
                    value: defaultColorPreset.id,
                    label: defaultColorPreset.name,
                  },
                ]}
                onSelect={() => {}}
                onSave={() => {}}
                items={[]}
                disabled
              />
            </div>
          </div>
        }
      >
        <div
          id="export-actions"
          className="[&:has(>[data-export-live])>.export-placeholder]:hidden"
        >
          <div className="export-placeholder">
            <Button size="sm" disabled aria-label="Export JPG">
              <Download aria-hidden="true" />
              <span className="hidden md:inline">Export JPG</span>
            </Button>
          </div>
        </div>
      </AppHeader>
      <input
        ref={input}
        type="file"
        multiple
        accept={`image/jpeg,image/png,.jpg,.jpeg,.png${platform().decodeCr3 ? ',.cr3' : ''}`}
        aria-label="Choose photos"
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          if (files.length) addFiles(files);
          event.currentTarget.value = '';
        }}
      />
      <main
        className="relative flex min-h-0 flex-1 flex-col"
        aria-busy={previewLoading}
      >
        <AppNotificationStack>
          {error && (
            <AppNotification
              role="alert"
              icon={<TriangleAlert aria-hidden="true" />}
              dismissLabel="Dismiss error notification"
              onDismiss={() => setError('')}
            >
              <span className="whitespace-pre-line">{error}</span>
            </AppNotification>
          )}
        </AppNotificationStack>
        <Suspense fallback={<EmptyWorkspace {...canvasProps} />}>
          <NegativeWorkspace
            {...canvasProps}
            photo={photo}
            loading={previewLoading || loading}
            documentKey={session.activeId ?? 'empty'}
            viewKeys={viewKeys}
            onPreviewReady={previewReady}
            onRequestPhotoDetail={requestPhotoDetail}
            detailLoading={detailLoading}
            zoomHost={zoomHost}
            historyHost={historyHost}
            presetToolbarHost={presetToolbarHost}
            thumbnail={activeFrame?.thumbnailUrl}
            orientation={edits.orientations.get(session.activeId ?? '')}
            edits={edits}
            exportPhotos={exportPhotos}
            activePhotoId={session.activeId ?? ''}
            batchBusy={!!batch}
            onExportAll={exportAll}
            onExportError={setError}
            filmRoll={
              session.items.length > 1
                ? (thumbnails, renderPhotoActions) => (
                    <FilmRoll
                      className="shrink-0"
                      photos={session.items.map((item) => {
                        const preview = thumbnails.get(item.id);
                        const thumbnailStatus = preview?.failed
                          ? 'failed'
                          : preview?.loading
                            ? 'loading'
                            : undefined;
                        return {
                          id: item.id,
                          src: preview?.src ?? '',
                          name: item.photo.name,
                          thumbnailStatus,
                          dirty: edits.dirtyIds.has(item.id),
                        };
                      })}
                      renderPhotoActions={renderPhotoActions}
                      disabled={loading || !!batch}
                      activePhotoId={session.activeId ?? undefined}
                      onSelectPhoto={(id) => !batch && void selectPhoto(id)}
                      onClosePhoto={(id) => !batch && requestClose(id)}
                    />
                  )
                : undefined
            }
          />
        </Suspense>
      </main>
    </div>
  );
}
