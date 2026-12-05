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
import { Download, LoaderCircle, Save, TriangleAlert } from 'lucide-react';
import { AppHeader } from '@/components/layout/app-header';
import {
  AppNotification,
  AppNotificationStack,
} from '@/components/ui/app-notification';
import { Button } from '@/components/ui/button';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { ActionMenu } from '@/components/ui/action-menu';
import { IconButton } from '@/components/ui/icon-button';
import { usePhotoEditActions } from '@/features/photo/use-photo-edit-actions';
import { FilmRoll, type FilmRollProps } from '@/components/ui/film-roll';
import type { PhotoFeedback } from '@/features/photo/negative-workspace';
import type { RollThumbnail } from '@/features/photo/use-roll-thumbnails';
import { EmptyWorkspace } from '@/features/photo/empty-workspace';
import {
  platform,
  type AvailableUpdate,
  type UpdateCheckResult,
} from '@/lib/platform';
import { PresetToolbar } from '@/features/presets/preset-toolbar';
import { defaultColorPreset } from '../../core/src/color-presets';
import { PhotoActions } from '@/features/photo/photo-actions';
import { useFrameEdits } from '@/features/photo/use-frame-edits';
import { usePhotoSession } from '@/features/photo/use-photo-session';
import { useConfigurationValue } from '@/hooks/use-configuration-value';
import { usePlatform } from '@/hooks/use-platform';

const loadWorkspace = () => import('@/features/photo/negative-workspace');
const NegativeWorkspace = lazy(() =>
  loadWorkspace().then(({ NegativeWorkspace }) => ({
    default: NegativeWorkspace,
  })),
);

export default function App() {
  const { isWeb } = usePlatform();
  const updates = platform().updates;
  const [availableUpdate, setAvailableUpdate] =
    useState<AvailableUpdate | null>(null);
  const [updateCheckMessage, setUpdateCheckMessage] = useState('');
  useEffect(() => {
    if (!updates) return;
    let active = true;
    let messageTimeout: number | undefined;
    const showResult = (result: UpdateCheckResult, manual: boolean) => {
      if (!active) return;
      if (result.status === 'available') {
        window.clearTimeout(messageTimeout);
        setUpdateCheckMessage('');
        setAvailableUpdate(result.release);
      } else if (manual) {
        setAvailableUpdate(null);
        window.clearTimeout(messageTimeout);
        setUpdateCheckMessage(
          result.status === 'current'
            ? 'You’re using the latest version.'
            : 'Could not check for updates. Try again later.',
        );
        messageTimeout = window.setTimeout(
          () => setUpdateCheckMessage(''),
          5000,
        );
      }
    };
    void updates.startup?.then((result) => showResult(result, false));
    const unsubscribe = updates.onCheckRequested(() => {
      void updates.check().then((result) => showResult(result, true));
    });
    return () => {
      active = false;
      window.clearTimeout(messageTimeout);
      unsubscribe();
    };
  }, [updates]);
  const desktopFilmRollVisible = useConfigurationValue('showFilmRoll', true);
  const [webFilmRollVisible, setWebFilmRollVisible] = useState(true);
  const showFilmRoll = isWeb ? webFilmRollVisible : desktopFilmRollVisible;
  const [editMenuHost, setEditMenuHost] = useState<HTMLDivElement | null>(null);
  const [presetToolbarHost, setPresetToolbarHost] =
    useState<HTMLDivElement | null>(null);
  const [historyHost, setHistoryHost] = useState<HTMLDivElement | null>(null);
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [batch, setBatch] = useState<string>();
  const batchAbort = useRef<AbortController | null>(null);
  const [photoFeedback, setPhotoFeedback] = useState<PhotoFeedback>();
  const showPhotoFeedback = useCallback(
    (message: string, tone: PhotoFeedback['tone'] = 'success') => {
      setPhotoFeedback((previous) => ({
        message,
        tone,
        revision: (previous?.revision ?? 0) + 1,
      }));
    },
    [],
  );
  useEffect(() => {
    if (!photoFeedback) return;
    const timeout = window.setTimeout(
      () => setPhotoFeedback(undefined),
      photoFeedback.tone === 'error' ? 4500 : 1800,
    );
    return () => window.clearTimeout(timeout);
  }, [photoFeedback]);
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
  } = usePhotoSession(showPhotoFeedback);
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
  const editPicker = useRef<HTMLInputElement>(null);
  const editImportTarget = useRef<string | null>(null);
  const requestEditImport = () => {
    editImportTarget.current = session.activeId;
    editPicker.current?.click();
  };
  const actions = usePhotoEditActions({
    frames: session.items,
    activeId: session.activeId,
    edits,
    closePhoto,
    disposeRoll,
    reportError: setError,
    reportSaved: () => showPhotoFeedback('File saved'),
    requestImport: requestEditImport,
    blocked: !!progress || !!batch,
  });
  const pendingEditAction = actions.pending;
  const clearEdits = pendingEditAction?.kind === 'clear';
  const importEdits = pendingEditAction?.kind === 'import';
  const dismissOne = pendingEditAction?.kind === 'close';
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
  const importQueue = useRef<
    (
      | { files: readonly File[]; source: 'picker' | 'drop' }
      | { read: () => Promise<File>; source: 'recent' }
    )[]
  >([]);
  const drainingImports = useRef(false);
  const queueImport = useCallback(
    (request: (typeof importQueue.current)[number]) => {
      if (batchAbort.current) return;
      void loadWorkspace().catch(() => {});
      importQueue.current.push(request);
      if (drainingImports.current) return;
      drainingImports.current = true;
      void (async () => {
        try {
          while (importQueue.current.length) {
            const next = importQueue.current.shift();
            if (!next) break;
            if (next.source !== 'recent') {
              await openFiles(next.files, next.source);
              continue;
            }
            const queue = importQueue.current;
            try {
              const file = await next.read();
              if (queue === importQueue.current)
                await openFiles([file], next.source);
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
    [openFiles, setError],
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
      if (files?.length) addFiles(Array.from(files), 'drop');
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

  const renderFilmRoll = (
    thumbnails?: ReadonlyMap<string, RollThumbnail>,
    renderPhotoActions?: FilmRollProps['renderPhotoActions'],
  ) => {
    if (!showFilmRoll || !session.items.length) return null;

    return (
      <FilmRoll
        className="shrink-0"
        photos={session.items.map((item) => {
          const preview = thumbnails?.get(item.id);
          const thumbnailStatus = preview?.failed
            ? 'failed'
            : !preview || preview.loading
              ? 'loading'
              : undefined;
          return {
            id: item.id,
            src: preview?.src ?? '',
            name: item.photo.name,
            thumbnailStatus,
            saved: edits.savedIds.has(item.id),
            dirty: edits.dirtyIds.has(item.id),
          };
        })}
        renderPhotoActions={renderPhotoActions}
        disabled={!thumbnails || loading || !!batch || actions.busy}
        activePhotoId={session.activeId ?? undefined}
        onSelectPhoto={(id) => !batch && void selectPhoto(id)}
        onClosePhoto={(id) => actions.requestClose(id)}
      />
    );
  };

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-app-base text-content-primary">
      {pendingEditAction && (
        <ConfirmationDialog
          title={
            clearEdits
              ? 'Clear all edits?'
              : importEdits
                ? 'Replace unsaved edits?'
                : dismissOne
                  ? 'Close photo?'
                  : pendingEditAction.kind === 'window'
                    ? 'Close FrameLab?'
                    : 'Dispose roll?'
          }
          description={
            pendingEditAction.kind === 'clear' ? (
              <>
                Reset all edits for {actions.target?.photo.name}, including
                calibration, crop, rotation, and flips. This also removes the
                saved edits for this photo.
                {pendingEditAction.locations.length > 0 && (
                  <span className="mt-2 block break-all">
                    Saved edits to remove:{' '}
                    {pendingEditAction.locations.join(', ')}
                  </span>
                )}
              </>
            ) : importEdits ? (
              <>
                Replace the unsaved edits for {actions.target?.photo.name} with
                the imported edits?
              </>
            ) : dismissOne ? (
              <>{actions.target?.photo.name} has unsaved changes.</>
            ) : actions.dirtyTargets.length ? (
              <>{actions.dirtyTargets.length} photos have unsaved changes.</>
            ) : (
              <>Close all {session.items.length} photos in this session?</>
            )
          }
          confirmLabel={
            clearEdits
              ? 'Clear all edits'
              : importEdits
                ? 'Replace edits'
                : actions.dirtyTargets.length
                  ? 'Discard changes'
                  : 'Dispose roll'
          }
          confirmColor={clearEdits ? 'crimson' : undefined}
          alternate={
            !clearEdits && !importEdits && actions.dirtyTargets.length
              ? {
                  label: 'Save and close',
                  onSelect: () => void actions.saveAndClose(),
                }
              : undefined
          }
          busy={actions.busy}
          error={actions.dialogError}
          onCancel={actions.cancel}
          onConfirm={() => void actions.confirm()}
        />
      )}
      <input
        ref={editPicker}
        type="file"
        accept=".framelab"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) actions.importFile(file, editImportTarget.current);
          event.currentTarget.value = '';
        }}
      />
      <AppHeader
        fileMenuItems={
          isWeb
            ? [
                {
                  label: 'Open photos…',
                  disabled: loading || !!batch || actions.busy,
                  onSelect: () => input.current?.click(),
                },
                {
                  label: 'Save edits',
                  disabled: !actions.canEdit,
                  onSelect: () => void actions.requestSave(),
                },
                {
                  label: 'Save all edits',
                  disabled: !actions.hasDirty || !actions.canEdit,
                  onSelect: () => void actions.requestSave(true),
                },
                {
                  label: 'Import edits…',
                  disabled: !actions.canEdit,
                  onSelect: requestEditImport,
                },
                {
                  label: 'Download edits…',
                  disabled: !actions.canEdit,
                  onSelect: () => void actions.download(),
                },
                {
                  label: 'Export…',
                  disabled: !photo || loading || !!batch,
                  separatorBefore: true,
                  onSelect: () =>
                    document
                      .querySelector<HTMLButtonElement>(
                        '#export-actions [data-export-live] button:first-of-type',
                      )
                      ?.click(),
                },
              ]
            : undefined
        }
        editMenu={isWeb && <div ref={setEditMenuHost} className="contents" />}
        viewMenuItems={
          isWeb
            ? [
                {
                  label: showFilmRoll ? 'Hide Film Roll' : 'Show Film Roll',
                  onSelect: () => setWebFilmRollVisible(!showFilmRoll),
                },
              ]
            : undefined
        }
        zoomAction={<div ref={setZoomHost} />}
        historyAction={<div ref={setHistoryHost} />}
        photoAction={
          <>
            <PhotoActions
              hasPhoto={session.items.length > 0}
              loading={loading || !!batch || actions.busy}
              onOpen={() => input.current?.click()}
              onClose={() => actions.requestClose()}
              onSaveEdits={() => void actions.requestSave()}
              photoCount={session.items.length}
              onDisposeRoll={actions.requestRoll}
            />
            <IconButton
              label="Save edits"
              disabled={!actions.canEdit}
              aria-busy={actions.busy || undefined}
              onClick={() => void actions.requestSave()}
            >
              {actions.busy ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin motion-reduce:animate-none"
                />
              ) : (
                <Save aria-hidden="true" className="size-4" />
              )}
            </IconButton>
          </>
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
        accept={
          platform().decodeRawPhoto
            ? undefined
            : 'image/jpeg,image/png,.jpg,.jpeg,.png'
        }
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
          {updates && availableUpdate && (
            <AppNotification
              icon={<Download aria-hidden="true" />}
              action={{
                label: 'Open release',
                onClick: () => {
                  void updates.openRelease(availableUpdate.url).catch(() => {
                    setError(
                      'Could not open the FrameLab release in your browser.',
                    );
                  });
                },
              }}
              dismissLabel="Dismiss update notification"
              onDismiss={() => setAvailableUpdate(null)}
            >
              FrameLab {availableUpdate.version} is available.
            </AppNotification>
          )}
          {updateCheckMessage && (
            <AppNotification>{updateCheckMessage}</AppNotification>
          )}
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
        <Suspense
          fallback={
            <EmptyWorkspace {...canvasProps} filmRoll={renderFilmRoll()} />
          }
        >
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
            editMenuHost={editMenuHost}
            presetToolbarHost={presetToolbarHost}
            thumbnail={activeFrame?.thumbnailUrl}
            orientation={edits.orientations.get(session.activeId ?? '')}
            edits={edits}
            canClearEdits={actions.canEdit}
            onClearEdits={() => void actions.requestClear()}
            editActions={
              isWeb ? (
                <ActionMenu
                  label="Photo edit actions"
                  disabled={!actions.canEdit}
                  items={[
                    {
                      label: 'Save all edits',
                      disabled: !actions.hasDirty,
                      onSelect: () => void actions.requestSave(true),
                    },
                    {
                      label: 'Download edits…',
                      onSelect: () => void actions.download(),
                    },
                    {
                      label: 'Import edits…',
                      onSelect: requestEditImport,
                    },
                  ]}
                />
              ) : undefined
            }
            exportPhotos={exportPhotos}
            activePhotoId={session.activeId ?? ''}
            batchBusy={!!batch}
            onExportAll={exportAll}
            onExportError={setError}
            filmRoll={renderFilmRoll}
            photoFeedback={photoFeedback}
            showPhotoFeedback={showPhotoFeedback}
          />
        </Suspense>
      </main>
    </div>
  );
}
