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
import { PhotoActions } from '@/features/photo/photo-actions';
import { usePhotoSession } from '@/features/photo/use-photo-session';

const loadWorkspace = () => import('@/features/photo/negative-workspace');
const NegativeWorkspace = lazy(() =>
  loadWorkspace().then(({ NegativeWorkspace }) => ({
    default: NegativeWorkspace,
  })),
);

export default function App() {
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pendingDisposeRoll, setPendingDisposeRoll] = useState(false);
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
    orientPhoto,
  } = usePhotoSession();
  const viewKeys = useMemo(
    () => session.items.map(({ id }) => id),
    [session.items],
  );
  const activeFrame = session.items.find(({ id }) => id === session.activeId);
  const loading = !!progress;
  const input = useRef<HTMLInputElement>(null);
  const importQueue = useRef<File[][]>([]);
  const drainingImports = useRef(false);
  const addFiles = useCallback(
    (files: readonly File[]) => {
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
    },
    [],
  );
  const stopImport = () => {
    importQueue.current = [];
    cancelImport();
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
    progress && progress.total > 1
      ? `Adding photos · ${progress.done} of ${progress.total}`
      : previewLoading || progress
        ? 'Preparing preview…'
        : undefined;
  const canvasProps = {
    loadingLabel,
    onCancelLoading: progress || previewLoading ? stopImport : undefined,
    draggingPhoto: isDragging,
  };

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-app-base text-content-primary">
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
        photoAction={
          <PhotoActions
            hasPhoto={session.items.length > 0}
            loading={loading}
            onOpen={() => input.current?.click()}
            onClose={closePhoto}
            photoCount={session.items.length}
            onDisposeRoll={() => setPendingDisposeRoll(true)}
          />
        }
      >
        <Button size="sm" disabled>
          <Download aria-hidden="true" />
          Export · Coming soon
        </Button>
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
            loading={previewLoading}
            documentKey={session.activeId ?? 'empty'}
            viewKeys={viewKeys}
            onPreviewReady={previewReady}
            onRequestPhotoDetail={requestPhotoDetail}
            detailLoading={detailLoading}
            zoomHost={zoomHost}
            thumbnail={activeFrame?.thumbnailUrl}
            orientation={activeFrame?.orientation}
            onOrientPhoto={orientPhoto}
            filmRoll={
              session.items.length > 0 && (
                <FilmRoll
                  className="shrink-0"
                  photos={session.items.map((item) => ({
                    id: item.id,
                    src: item.thumbnailUrl,
                    name: item.photo.name,
                    orientation: item.orientation,
                  }))}
                  activePhotoId={session.activeId ?? undefined}
                  onSelectPhoto={(id) => void selectPhoto(id)}
                />
              )
            }
          />
        </Suspense>
      </main>
    </div>
  );
}
