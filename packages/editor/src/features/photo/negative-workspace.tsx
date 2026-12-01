import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ScanLine } from 'lucide-react';
import { Stage, Layer, Group, Rect, Image as CanvasImage } from 'react-konva';
import type Konva from 'konva';
import { EditorWorkspace, ToolSidebar } from '@/components/layout/editor-workspace';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Select } from '@/components/ui/select';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { PhotoIcon } from '@/components/icons/photo-icon';
import { formatBytes } from '@/lib/format-bytes';
import { EmptyPhotoCanvas } from './empty-workspace';
import type { LoadedPhoto } from './load-photo';
import { PhotoDropOverlay } from './photo-drop-overlay';
import { PhotoLoadingIndicator } from './photo-loading-indicator';
import { PhotoNavigator } from './photo-navigator';
import { PhotoZoomSlider } from './photo-zoom-slider';
import { usePhotoView } from './use-photo-view';
import { useColorNegative } from './use-color-negative';

const padding = 28;
const emptyDimensions = { width: 1000, height: 1000 };
const processes = [{ value: 'color-negative', label: 'Color Negative' }];
const views = [
  { value: 'negative', label: 'Negative' },
  { value: 'positive', label: 'Positive' },
] as const;

export function NegativeWorkspace({
  photo,
  thumbnail,
  documentKey,
  viewKeys,
  filmRoll,
  zoomHost,
  loading = false,
  loadingLabel,
  onCancelLoading,
  draggingPhoto = false,
  onPreviewReady,
  onRequestPhotoDetail,
  detailLoading,
}: {
  photo: LoadedPhoto | null;
  thumbnail?: string;
  documentKey: string;
  viewKeys?: readonly string[];
  filmRoll?: ReactNode;
  zoomHost?: HTMLElement | null;
  loading?: boolean;
  loadingLabel?: string;
  onCancelLoading?: () => void;
  draggingPhoto?: boolean;
  onPreviewReady?: (photo: LoadedPhoto) => void;
  onRequestPhotoDetail?: (photo: LoadedPhoto) => void;
  detailLoading?: LoadedPhoto | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const layer = useRef<Konva.Layer>(null);
  const overviewStart = useRef({ x: 0, y: 0 });
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [process, setProcess] = useState('color-negative');
  const [view, setView] = useState<'negative' | 'positive'>('positive');
  const conversion = useColorNegative(
    process === 'color-negative' ? photo?.sourceFile : undefined,
  );
  const positive =
    view === 'positive' && conversion && 'image' in conversion
      ? conversion
      : undefined;
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const ready = size.width > 1 && size.height > 1;
  useEffect(() => {
    if (!photo || !ready || !onPreviewReady) return;
    let secondFrame = 0;
    const frame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => onPreviewReady(photo));
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(secondFrame);
    };
  }, [photo, ready, onPreviewReady]);

  const dimensions = photo?.document.photo.dimensions ?? emptyDimensions;
  const { width, height } = dimensions;
  const viewport = useMemo(() => ({
    width: Math.max(1, size.width - padding * 2),
    height: Math.max(1, size.height - padding * 2),
  }), [size]);
  const disabled = !photo || loading || !ready;
  const navigation = usePhotoView({
    host, photo: dimensions, viewport, documentKey, disabled, liveKeys: viewKeys,
  });
  const { scale, x, y } = navigation.state.view;
  const fit = navigation.state.setting === 'fit';
  const pixelRatio = navigation.pixelRatio;
  useEffect(() => {
    if (
      view === 'negative' &&
      photo?.embeddedPreview &&
      ready &&
      !loading &&
      !detailLoading
    ) {
      onRequestPhotoDetail?.(photo);
    }
  }, [view, photo, ready, loading, detailLoading, onRequestPhotoDetail]);
  useLayoutEffect(() => {
    layer.current?.getCanvas().setPixelRatio(pixelRatio);
    layer.current?.batchDraw();
  }, [pixelRatio, photo]);
  const [alphaMatte] = useState(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--color-caption-white').trim(),
  );
  const image = photo?.previewImage &&
    scale * pixelRatio <= Math.min(photo.previewImage.width / width, photo.previewImage.height / height)
    ? photo.previewImage : photo?.image;

  return (
    <EditorWorkspace>
      {zoomHost && createPortal(
        <PhotoZoomSlider
          compact label="Toolbar zoom" fit={fit} scale={scale} photo={dimensions}
          viewport={viewport} disabled={disabled} onZoom={navigation.zoom}
        />,
        zoomHost,
      )}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-workspace-base">
        <div
          ref={host}
          data-photo-canvas
          data-view-pan-intent={!!navigation.cursor}
          data-view-scale={scale}
          data-view-x={x}
          data-view-y={y}
          data-view-mode={fit ? 'fit' : 'manual'}
          tabIndex={photo ? 0 : undefined}
          aria-label="Photo viewport"
          style={{ cursor: navigation.cursor }}
          className="relative flex min-h-[40vh] min-w-0 flex-1 flex-col overflow-hidden outline-none md:min-h-0"
        >
          {photo ? (
            <>
              {detailLoading === photo && (
                <div
                  role="status"
                  className="pointer-events-none absolute bottom-3 right-3 z-20 w-40 rounded-md bg-panel-base px-3 py-2 text-xs text-content-primary"
                >
                  <p>Loading RAW detail…</p>
                  <div
                    aria-hidden="true"
                    className="mt-1.5 h-1 overflow-hidden rounded-full bg-input-base"
                  >
                    <div className="h-full w-1/3 rounded-full bg-accent-color motion-safe:animate-[raw-detail-progress_1.2s_ease-in-out_infinite_alternate]" />
                  </div>
                </div>
              )}
              {loadingLabel && <PhotoLoadingIndicator label={loadingLabel} onCancel={onCancelLoading} />}
              {draggingPhoto && <PhotoDropOverlay />}
              <div role="img" aria-label={`Photo preview: ${photo.document.photo.name}`}>
                <Stage width={size.width} height={size.height}>
                  <Layer
                    ref={layer} listening={false}
                    clipX={padding} clipY={padding}
                    clipWidth={viewport.width} clipHeight={viewport.height}
                  >
                    <Group x={padding + x} y={padding + y} scaleX={scale} scaleY={scale}>
                      <Rect width={width} height={height} fill={alphaMatte} />
                      <CanvasImage
                        image={positive?.image ?? image}
                        width={width}
                        height={height}
                      />
                    </Group>
                  </Layer>
                </Stage>
              </div>
            </>
          ) : (
            <EmptyPhotoCanvas {...{ loadingLabel, onCancelLoading, draggingPhoto }} />
          )}
        </div>
        {filmRoll}
      </div>
      <ToolSidebar aria-label="Photo tools">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <PhotoNavigator
            photo={dimensions}
            viewport={viewport}
            view={navigation.state.view}
            preview={positive?.overviewUrl ?? thumbnail ?? ''}
            mode={fit ? 'fit' : 'manual'}
            status={loading ? 'busy' : !photo ? 'empty' : disabled || !thumbnail ? 'busy' : 'ready'}
            onZoom={navigation.zoom}
            onPan={navigation.session.pan}
            onPanStart={() => {
              navigation.beginOverviewPan();
              overviewStart.current = { x, y };
            }}
            onPanCancel={() => navigation.session.pan(overviewStart.current.x, overviewStart.current.y)}
          />
          <SidebarSection id="photo" title="Photo info" iconTone="photo" icon={<PhotoIcon />}>
            {photo ? (
              <dl className="space-y-2 text-xs text-content-secondary">
                <div><dt className="sr-only">Filename</dt><dd className="break-all font-medium">{photo.document.photo.name}</dd></div>
                <div className="flex justify-between gap-2"><dt>Dimensions</dt><dd>{width} × {height} px</dd></div>
                <div className="flex justify-between gap-2"><dt>File size</dt><dd>{formatBytes(photo.document.photo.byteLength)}</dd></div>
              </dl>
            ) : <p className="text-xs text-content-muted">No photo open</p>}
          </SidebarSection>
          <SidebarSection
            id="process"
            title="Process"
            icon={<ScanLine />}
            iconTone="primary"
          >
            <div className="space-y-2">
              <Select
                aria-label="Process"
                options={processes}
                value={process}
                onValueChange={setProcess}
              />
              <SegmentedControl
                label="Preview mode"
                options={views}
                value={view}
                onValueChange={setView}
                disabled={!photo}
              />
              {photo && view === 'positive' && !positive && (
                <p role="status" className="text-xs text-content-secondary">
                  {conversion && 'error' in conversion
                    ? conversion.error
                    : 'Converting negative…'}
                </p>
              )}
            </div>
          </SidebarSection>
        </div>
      </ToolSidebar>
    </EditorWorkspace>
  );
}
