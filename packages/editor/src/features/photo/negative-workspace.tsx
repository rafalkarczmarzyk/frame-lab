import type { TiffCompression } from './export-tiff';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useId,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Contrast,
  Download,
  FlipHorizontal2,
  FlipVertical2,
  LoaderCircle,
  Palette,
  RotateCcw,
  RotateCw,
  ScanLine,
  Undo2,
} from 'lucide-react';
import { Stage, Layer, Group, Rect, Image as CanvasImage } from 'react-konva';
import type Konva from 'konva';
import {
  EditorWorkspace,
  ToolSidebar,
} from '@/components/layout/editor-workspace';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Select } from '@/components/ui/select';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { SplitButton } from '@/components/ui/split-button';
import {
  defaultNegativeAdjustments,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import {
  originalOrientation,
  orientedSize,
  unorientPoint,
  type OrientationAction,
  type PhotoOrientation,
} from '../../../../core/src/photo-orientation';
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
import { pickNeutral } from './pick-neutral';
import {
  photoExportName,
  renderPhotoExport,
  type PhotoExportFormat,
} from './export-photo';
import type { NegativeRollExportOptions } from './export-negative-roll';
import {
  readExportQuality,
  storeExportQuality,
} from '@/lib/export-preferences';
import { platform } from '@/lib/platform';

const padding = 28;
const emptyDimensions = { width: 1000, height: 1000 };
const processes = [{ value: 'color-negative', label: 'Color Negative' }];
const views = [
  { value: 'negative', label: 'Negative' },
  { value: 'positive', label: 'Positive' },
] as const;
const orientationControls = [
  ['left', 'Rotate left 90°', RotateCcw],
  ['right', 'Rotate right 90°', RotateCw],
  ['horizontal', 'Flip horizontally', FlipVertical2],
  ['vertical', 'Flip vertically', FlipHorizontal2],
  ['reset', 'Reset orientation', Undo2],
] as const;
const adjustmentSections = [
  {
    title: 'Tone',
    icon: Contrast,
    controls: [
      ['exposure', 'Exposure'],
      ['contrast', 'Contrast'],
      ['highlights', 'Highlights'],
      ['shadows', 'Shadows'],
      ['whites', 'Whites'],
      ['blacks', 'Blacks'],
    ],
  },
  {
    title: 'Color',
    icon: Palette,
    controls: [
      ['temperature', 'Temperature'],
      ['tint', 'Tint'],
      ['saturation', 'Saturation'],
    ],
  },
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
  orientation = originalOrientation,
  onOrientPhoto,
  exportPhotos = [],
  activePhotoId = '',
  batchBusy = false,
  onExportAll,
  onExportError,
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
  orientation?: PhotoOrientation;
  onOrientPhoto?: (action: OrientationAction) => void;
  exportPhotos?: readonly {
    id: string;
    file: File;
    orientation?: PhotoOrientation;
  }[];
  activePhotoId?: string;
  batchBusy?: boolean;
  onExportAll?: (options: NegativeRollExportOptions) => void;
  onExportError?: (message: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const layer = useRef<Konva.Layer>(null);
  const overviewStart = useRef({ x: 0, y: 0 });
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [process, setProcess] = useState('color-negative');
  const [view, setView] = useState<'negative' | 'positive'>('positive');
  const [frameAdjustments, setFrameAdjustments] = useState(
    () => new Map<string, NegativeAdjustments>(),
  );
  const [neutralPicker, setNeutralPicker] = useState<string | null>(null);
  const [neutralError, setNeutralError] = useState('');
  const compressionId = useId();
  const [tiffCompression, setTiffCompression] =
    useState<TiffCompression>('zip');
  const [exportFormat, setExportFormat] = useState<PhotoExportFormat>('jpg');
  const [jpegQuality, setJpegQuality] = useState(readExportQuality);
  const [singleExporting, setSingleExporting] = useState(false);
  const exporting = singleExporting || batchBusy;
  const exportTarget = document.getElementById('export-actions');
  const adjustments =
    frameAdjustments.get(documentKey) ?? defaultNegativeAdjustments;
  const adjust = (values: Partial<NegativeAdjustments>) => {
    setFrameAdjustments((previous) => {
      const next = new Map(
        [...previous].filter(([key]) => !viewKeys || viewKeys.includes(key)),
      );
      next.set(documentKey, {
        ...(previous.get(documentKey) ?? defaultNegativeAdjustments),
        ...values,
      });
      return next;
    });
  };
  const conversion = useColorNegative(
    process === 'color-negative' ? photo?.sourceFile : undefined,
    adjustments,
  );
  const positive =
    view === 'positive' && conversion && 'image' in conversion
      ? conversion
      : undefined;
  const pickingNeutral = neutralPicker === documentKey && !!positive;
  useEffect(() => storeExportQuality(jpegQuality), [jpegQuality]);
  useEffect(() => {
    if (!pickingNeutral) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNeutralPicker(null);
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [pickingNeutral]);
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

  const sourceDimensions = photo?.document.photo.dimensions ?? emptyDimensions;
  const dimensions = useMemo(
    () => orientedSize(sourceDimensions, orientation),
    [sourceDimensions, orientation],
  );
  const { width, height } = dimensions;
  const viewport = useMemo(
    () => ({
      width: Math.max(1, size.width - padding * 2),
      height: Math.max(1, size.height - padding * 2),
    }),
    [size],
  );
  const disabled = !photo || loading || !ready || exporting;
  const navigation = usePhotoView({
    host,
    photo: dimensions,
    viewport,
    documentKey,
    disabled: disabled || pickingNeutral,
    liveKeys: viewKeys,
    orientation,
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
    getComputedStyle(document.documentElement)
      .getPropertyValue('--color-caption-white')
      .trim(),
  );
  const image =
    photo?.previewImage &&
    scale * pixelRatio <=
      Math.min(
        photo.previewImage.width / sourceDimensions.width,
        photo.previewImage.height / sourceDimensions.height,
      )
      ? photo.previewImage
      : photo?.image;
  const exportFile = exportPhotos.find(({ id }) => id === activePhotoId)?.file;
  const exportQuality = exportFormat === 'jpg' ? jpegQuality / 100 : 1;
  const compression = exportFormat === 'tiff' ? tiffCompression : 'none';
  const exportRequest = useMemo(
    () =>
      exportFile && {
        file: exportFile,
        format: exportFormat,
        quality: exportQuality,
        compression,
        adjustments,
        orientation,
      },
    [
      exportFile,
      exportFormat,
      exportQuality,
      compression,
      adjustments,
      orientation,
    ],
  );
  const [prepared, setPrepared] = useState<{
    request: NonNullable<typeof exportRequest>;
    blob?: Blob;
    error?: string;
  }>();
  useEffect(() => {
    if (!exportRequest || loading || batchBusy) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void renderPhotoExport({
        ...exportRequest,
        signal: controller.signal,
      }).then(
        (blob) => {
          if (!controller.signal.aborted)
            setPrepared({ request: exportRequest, blob });
        },
        (cause: unknown) => {
          if (!controller.signal.aborted)
            setPrepared({
              request: exportRequest,
              error:
                cause instanceof Error
                  ? cause.message
                  : 'Could not prepare export.',
            });
        },
      );
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [exportRequest, loading, batchBusy]);
  const currentExport =
    prepared?.request === exportRequest ? prepared : undefined;
  const exportCurrent = async () => {
    if (!exportFile || !currentExport?.blob || exporting || loading) return;
    setSingleExporting(true);
    try {
      const blob = currentExport.blob;
      await platform().saveFile(
        blob,
        photoExportName(exportFile.name, exportFormat),
      );
    } catch (cause) {
      onExportError?.(
        `${exportFile.name}: ${cause instanceof Error ? cause.message : 'Could not export photo.'}`,
      );
    } finally {
      setSingleExporting(false);
    }
  };
  const exportStatus = exporting
    ? 'Exporting…'
    : loading
      ? 'Opening photo…'
      : `Export ${exportFormat.toUpperCase()}`;

  return (
    <EditorWorkspace>
      {zoomHost &&
        createPortal(
          <PhotoZoomSlider
            compact
            label="Toolbar zoom"
            fit={fit}
            scale={scale}
            photo={dimensions}
            viewport={viewport}
            disabled={disabled}
            onZoom={navigation.zoom}
          />,
          zoomHost,
        )}
      {exportTarget &&
        createPortal(
          <span data-export-live className="inline-flex">
            <SplitButton
              size="sm"
              aria-label={`Export ${exportFormat.toUpperCase()}`}
              menuLabel="Export actions"
              primaryTooltip={
                !photo
                  ? `Open a photo to export ${exportFormat.toUpperCase()}`
                  : exportStatus
              }
              primaryDisabled={!currentExport?.blob || loading || exporting}
              aria-busy={loading || exporting || undefined}
              onClick={() => void exportCurrent()}
              items={[
                {
                  label: 'Export all',
                  icon: <Download />,
                  disabled:
                    !onExportAll ||
                    exportPhotos.length < 2 ||
                    loading ||
                    exporting,
                  onSelect: () =>
                    onExportAll?.({
                      format: exportFormat,
                      quality: jpegQuality,
                      compression: tiffCompression,
                      adjustments: frameAdjustments,
                    }),
                },
              ]}
            >
              {exporting || loading ? (
                <LoaderCircle
                  className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : (
                <Download className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden md:inline">{exportStatus}</span>
            </SplitButton>
          </span>,
          exportTarget,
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
          style={{ cursor: pickingNeutral ? 'crosshair' : navigation.cursor }}
          onClick={(event) => {
            if (!pickingNeutral || !positive) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const localX = event.clientX - rect.left - padding;
            const localY = event.clientY - rect.top - padding;
            const u = (localX - x) / (width * scale);
            const v = (localY - y) / (height * scale);
            if (
              localX < 0 ||
              localY < 0 ||
              localX >= viewport.width ||
              localY >= viewport.height ||
              u < 0 ||
              v < 0 ||
              u >= 1 ||
              v >= 1
            )
              return;
            const source = unorientPoint({ x: u, y: v }, orientation);
            const sampled = pickNeutral(
              positive.image,
              source.x * positive.image.width,
              source.y * positive.image.height,
              adjustments,
            );
            if (!sampled) {
              setNeutralError('Pick a neutral area with visible detail.');
              return;
            }
            adjust(sampled);
            setNeutralError('');
            setNeutralPicker(null);
          }}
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
              {loadingLabel && (
                <PhotoLoadingIndicator
                  label={loadingLabel}
                  onCancel={onCancelLoading}
                />
              )}
              {draggingPhoto && <PhotoDropOverlay />}
              <div
                role="img"
                aria-label={`Photo preview: ${photo.document.photo.name}`}
              >
                <Stage width={size.width} height={size.height}>
                  <Layer
                    ref={layer}
                    listening={false}
                    clipX={padding}
                    clipY={padding}
                    clipWidth={viewport.width}
                    clipHeight={viewport.height}
                  >
                    <Group
                      x={padding + x}
                      y={padding + y}
                      scaleX={scale}
                      scaleY={scale}
                    >
                      <Rect width={width} height={height} fill={alphaMatte} />
                      <Group
                        x={width / 2}
                        y={height / 2}
                        scaleX={orientation.mirrored ? -1 : 1}
                      >
                        <Group rotation={orientation.quarterTurns * 90}>
                          <CanvasImage
                            image={positive?.image ?? image}
                            x={-sourceDimensions.width / 2}
                            y={-sourceDimensions.height / 2}
                            width={sourceDimensions.width}
                            height={sourceDimensions.height}
                          />
                        </Group>
                      </Group>
                    </Group>
                  </Layer>
                </Stage>
              </div>
            </>
          ) : (
            <EmptyPhotoCanvas
              {...{ loadingLabel, onCancelLoading, draggingPhoto }}
            />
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
            orientation={orientation}
            mode={fit ? 'fit' : 'manual'}
            status={
              loading
                ? 'busy'
                : !photo
                  ? 'empty'
                  : disabled || !thumbnail
                    ? 'busy'
                    : 'ready'
            }
            onZoom={navigation.zoom}
            onPan={navigation.session.pan}
            onPanStart={() => {
              navigation.beginOverviewPan();
              overviewStart.current = { x, y };
            }}
            onPanCancel={() =>
              navigation.session.pan(
                overviewStart.current.x,
                overviewStart.current.y,
              )
            }
          />
          <SidebarSection
            id="photo"
            title="Photo info"
            iconTone="photo"
            icon={<PhotoIcon />}
          >
            {photo ? (
              <dl className="space-y-2 text-xs text-content-secondary">
                <div>
                  <dt className="sr-only">Filename</dt>
                  <dd className="break-all font-medium">
                    {photo.document.photo.name}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Dimensions</dt>
                  <dd>
                    {width} × {height} px
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>File size</dt>
                  <dd>{formatBytes(photo.document.photo.byteLength)}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-xs text-content-muted">No photo open</p>
            )}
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
                onValueChange={(next) => {
                  setView(next);
                  setNeutralPicker(null);
                }}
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
          {photo && (
            <SidebarSection
              id="orientation"
              title="Orientation"
              icon={<RotateCw />}
            >
              <div
                role="group"
                aria-label="Frame orientation"
                className="flex flex-wrap gap-1"
              >
                {orientationControls.map(([action, label, Icon]) => (
                  <IconButton
                    key={action}
                    label={label}
                    disabled={
                      !onOrientPhoto ||
                      loading ||
                      (action === 'reset' &&
                        !orientation.quarterTurns &&
                        !orientation.mirrored)
                    }
                    onClick={() => onOrientPhoto?.(action)}
                  >
                    <Icon aria-hidden="true" />
                  </IconButton>
                ))}
              </div>
            </SidebarSection>
          )}
          {photo &&
            adjustmentSections.map(({ title, icon: Icon, controls }) => (
              <SidebarSection
                key={title}
                id={title.toLowerCase()}
                title={title}
                icon={<Icon />}
              >
                {controls.map(([field, label]) => {
                  const exposure = field === 'exposure';
                  const value = adjustments[field];
                  const formatted = `${value > 0 ? '+' : ''}${exposure ? value.toFixed(2) : value}${exposure ? ' EV' : ''}`;
                  return (
                    <div key={field}>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span>{label}</span>
                        <span className="tabular-nums text-content-secondary">
                          {formatted}
                        </span>
                      </div>
                      <Slider
                        label={label}
                        valueText={formatted}
                        value={value}
                        min={exposure ? -4 : -100}
                        max={exposure ? 4 : 100}
                        step={exposure ? 0.05 : 1}
                        disabled={view !== 'positive'}
                        onValueChange={(next) => adjust({ [field]: next })}
                      />
                    </div>
                  );
                })}
                {title === 'Color' && (
                  <div className="space-y-2">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-pressed={pickingNeutral}
                      disabled={!positive}
                      onClick={() => {
                        setNeutralError('');
                        setNeutralPicker(pickingNeutral ? null : documentKey);
                      }}
                    >
                      {pickingNeutral
                        ? 'Cancel neutral picker'
                        : 'Pick neutral'}
                    </Button>
                    {pickingNeutral && (
                      <p
                        role="status"
                        className="text-xs text-content-secondary"
                      >
                        {neutralError ||
                          'Click a neutral gray area in the positive.'}
                      </p>
                    )}
                  </div>
                )}
              </SidebarSection>
            ))}
          <SidebarSection
            id="export"
            defaultOpen={false}
            title="Export settings"
            iconTone="export"
            icon={<Download />}
          >
            <fieldset disabled={exporting}>
              <SegmentedControl
                label="Export format"
                value={exportFormat}
                onValueChange={(value) =>
                  setExportFormat(value as PhotoExportFormat)
                }
                disabled={exporting}
                options={[
                  { value: 'tiff', label: 'TIFF 16-bit' },
                  { value: 'png', label: 'PNG' },
                  { value: 'jpg', label: 'JPG' },
                ]}
              />
              {exportFormat === 'tiff' && (
                <div className="mt-3 space-y-2">
                  <label htmlFor={compressionId} className="text-xs">
                    Compression
                  </label>
                  <Select
                    id={compressionId}
                    disabled={exporting}
                    value={tiffCompression}
                    onValueChange={(value) =>
                      setTiffCompression(value === 'none' ? 'none' : 'zip')
                    }
                    options={[
                      { value: 'zip', label: 'ZIP (Deflate)' },
                      { value: 'none', label: 'None' },
                    ]}
                  />
                </div>
              )}
              {exportFormat === 'jpg' && (
                <div className="mt-3">
                  <h3 className="mb-3 text-xs font-semibold">Image quality</h3>
                  <label className="mt-2 flex items-center justify-between text-xs">
                    JPEG quality <span>{jpegQuality}%</span>
                  </label>
                  <div className="mt-3">
                    <SegmentedControl
                      label="JPEG quality presets"
                      value={String(jpegQuality)}
                      onValueChange={(value) => setJpegQuality(Number(value))}
                      disabled={exporting}
                      options={[
                        {
                          value: '60',
                          label: 'Small',
                          tooltip: 'JPEG quality · 60%',
                        },
                        {
                          value: '75',
                          label: 'Balanced',
                          tooltip: 'JPEG quality · 75%',
                        },
                        {
                          value: '95',
                          label: 'Best',
                          tooltip: 'JPEG quality · 95%',
                        },
                      ]}
                    />
                  </div>
                  <div className="mt-3">
                    <Slider
                      id="negative-jpeg-quality"
                      label="JPEG quality"
                      min={1}
                      max={100}
                      step={1}
                      value={jpegQuality}
                      onValueChange={setJpegQuality}
                      disabled={exporting}
                    />
                  </div>
                </div>
              )}
            </fieldset>
            {exportRequest && (
              <p
                className="mt-3 flex justify-between gap-2 text-xs text-content-secondary"
                role="status"
              >
                <span>File size</span>
                <span>
                  {currentExport?.blob
                    ? formatBytes(currentExport.blob.size)
                    : currentExport?.error
                      ? 'Unavailable'
                      : 'Calculating…'}
                </span>
              </p>
            )}
            {currentExport?.error && (
              <p className="mt-2 text-xs text-notice-error" role="alert">
                {currentExport.error}
              </p>
            )}
          </SidebarSection>
          {photo && (
            <div className="mx-3 mb-3 flex justify-end">
              <Button
                size="sm"
                variant="outline"
                disabled={
                  view !== 'positive' ||
                  !Object.values(adjustments).some(Boolean)
                }
                onClick={() =>
                  setFrameAdjustments((previous) => {
                    const next = new Map(previous);
                    next.delete(documentKey);
                    return next;
                  })
                }
              >
                Reset adjustments
              </Button>
            </div>
          )}
        </div>
      </ToolSidebar>
    </EditorWorkspace>
  );
}
