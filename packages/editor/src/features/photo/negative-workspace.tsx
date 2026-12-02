import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { filmIso, type AnalogMetadata } from './analog-export-metadata';
import { MetadataSuggestionField } from './metadata-suggestion-field';
import { Switch } from '@/components/ui/switch';
import { NumberField } from '@/components/ui/number-field';
import {
  fullCrop,
  mapCrop,
  type CropRect,
} from '../../../../core/src/frame-crop';
import { renderPhotoOverview } from './render-photo-overview';
import { CropOverlay } from './crop-overlay';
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
  Crop,
  Download,
  Tags,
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
  orientPoint,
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

const emptyDimensions = { width: 1000, height: 1000 };
const processes = [{ value: 'color-negative', label: 'Color Negative' }];
const views = [
  { value: 'negative', label: 'Negative' },
  { value: 'positive', label: 'Positive' },
] as const;
const analogMetadataFields = [
  ['camera', 'Camera'],
  ['lens', 'Lens'],
  ['film', 'Film'],
] as const;
const defaultAnalogMetadata = {
  enabled: false,
  camera: '',
  lens: '',
  film: '',
  author: '',
  capturedAt: '',
};
const cropRatios = [
  { value: 'free', label: 'Free' },
  { value: 'original', label: 'Original' },
  ...['1:1', '3:2', '4:3', '4:5', '16:9'].map((value) => ({
    value,
    label: value,
  })),
];
type CropSettings = {
  rect: CropRect;
  proportion: string;
  swapped: boolean;
  angle: number;
};
const defaultCrop: CropSettings = {
  rect: fullCrop,
  proportion: 'free',
  swapped: false,
  angle: 0,
};
const orientationControls = [
  ['left', 'Rotate left 90°', RotateCcw],
  ['right', 'Rotate right 90°', RotateCw],
  ['horizontal', 'Flip horizontally', FlipVertical2],
  ['vertical', 'Flip vertically', FlipHorizontal2],
  ['reset', 'Reset orientation', Undo2],
] as const;
const adjustmentSections = [
  {
    title: 'Color',
    icon: Palette,
    controls: [
      ['temperature', 'Temperature'],
      ['tint', 'Tint'],
      ['saturation', 'Saturation'],
    ],
  },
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
  filmRoll?: (thumbnails: ReadonlyMap<string, string>) => ReactNode;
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
  const [metadataByFrame, setMetadataByFrame] = useState(
    () => new Map<string, AnalogMetadata>(),
  );
  const analogMetadata =
    metadataByFrame.get(documentKey) ?? defaultAnalogMetadata;
  const nominalIso = filmIso(analogMetadata.film);
  const updateAnalogMetadata = (patch: Partial<AnalogMetadata>) => {
    setMetadataByFrame((previous) =>
      new Map(
        [...previous].filter(([key]) => !viewKeys || viewKeys.includes(key)),
      ).set(documentKey, {
        ...(previous.get(documentKey) ?? defaultAnalogMetadata),
        ...patch,
      }),
    );
  };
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
  const rawFile =
    photo?.sourceFile && /\.cr3$/iu.test(photo.sourceFile.name)
      ? photo.sourceFile
      : undefined;
  const fullResult = useColorNegative(
    rawFile && conversion ? rawFile : undefined,
    adjustments,
    true,
  );
  const fullPositive =
    fullResult && 'image' in fullResult ? fullResult : undefined;
  const fullWidth = fullPositive?.image.width;
  const fullHeight = fullPositive?.image.height;
  const fullDimensions = useMemo(
    () =>
      fullWidth && fullHeight
        ? { width: fullWidth, height: fullHeight }
        : undefined,
    [fullWidth, fullHeight],
  );
  const developed =
    fullPositive ??
    (conversion && 'image' in conversion ? conversion : undefined);
  const positive = view === 'positive' ? developed : undefined;
  const rawDetailPending = !!rawFile && !fullResult;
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

  const sourceDimensions =
    fullDimensions ?? photo?.document.photo.dimensions ?? emptyDimensions;
  const dimensions = useMemo(
    () => orientedSize(sourceDimensions, orientation),
    [sourceDimensions, orientation],
  );
  const { width, height } = dimensions;
  const viewport = size;
  const [crops, setCrops] = useState(() => new Map<string, CropSettings>());
  const [cropDraft, setCropDraft] = useState<
    (CropSettings & { key: string }) | null
  >(null);
  const crop = crops.get(documentKey) ?? defaultCrop;
  const editingCrop =
    cropDraft?.key === documentKey && !loading ? cropDraft : null;
  const displayCrop = (rect: CropRect) =>
    mapCrop(rect, (point) => orientPoint(point, orientation));
  const sourceCrop = (rect: CropRect) =>
    mapCrop(rect, (point) => unorientPoint(point, orientation));
  const selectedRect = useMemo(
    () => mapCrop(crop.rect, (point) => orientPoint(point, orientation)),
    [crop.rect, orientation],
  );
  const cropped = !editingCrop && (crop.rect !== fullCrop || crop.angle !== 0);
  const output = useMemo(
    () => ({
      width: cropped ? selectedRect.width * width : width,
      height: cropped ? selectedRect.height * height : height,
    }),
    [cropped, selectedRect, width, height],
  );
  const cropCenterX = (selectedRect.x + selectedRect.width / 2) * width;
  const cropCenterY = (selectedRect.y + selectedRect.height / 2) * height;
  const cropAngle = crop.angle * (orientation.mirrored ? -1 : 1);
  const ratioFor = (settings: CropSettings) => {
    if (settings.proportion === 'free') return undefined;
    if (settings.proportion === 'original') return width / height;
    const [w = 1, h = 1] = settings.proportion.split(':').map(Number);
    return settings.swapped ? h / w : w / h;
  };
  const changeCropRatio = (settings: CropSettings) => {
    const ratio = ratioFor(settings);
    const rect = displayCrop(settings.rect);
    if (!ratio) {
      setCropDraft({ ...settings, key: documentKey });
      return;
    }
    const normalized = (ratio * height) / width;
    const w = Math.min(rect.width, rect.height * normalized);
    const h = w / normalized;
    setCropDraft({
      ...settings,
      key: documentKey,
      rect: sourceCrop({
        x: rect.x + (rect.width - w) / 2,
        y: rect.y + (rect.height - h) / 2,
        width: w,
        height: h,
      }),
    });
  };
  const saveCrop = (settings: CropSettings) => {
    setCrops((previous) =>
      new Map(
        [...previous].filter(([key]) => !viewKeys || viewKeys.includes(key)),
      ).set(documentKey, settings),
    );
    setCropDraft(null);
  };
  useEffect(() => {
    if (!editingCrop) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCropDraft(null);
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [editingCrop]);
  const disabled = !photo || loading || !ready || exporting;
  const navigation = usePhotoView({
    preservePixelScale: !!rawFile,
    panMargin: 0.25,
    host,
    photo: output,
    viewport,
    documentKey,
    disabled: disabled || (pickingNeutral && !editingCrop),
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
  const displayImage = positive?.image ?? image;
  const [croppedOverview, setCroppedOverview] = useState('');
  const overviewSource = positive?.image ?? photo?.previewImage ?? photo?.image;
  useEffect(() => {
    if (!cropped || !overviewSource) return;
    const frame = requestAnimationFrame(() => {
      setCroppedOverview(
        renderPhotoOverview(
          overviewSource,
          sourceDimensions,
          crop,
          orientation,
        ),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [cropped, overviewSource, crop, orientation, sourceDimensions]);

  const [rollThumbnails, setRollThumbnails] = useState(
    () => new Map<string, string>(),
  );
  useEffect(() => {
    if (!viewKeys) return;
    const frame = requestAnimationFrame(() => {
      setRollThumbnails((previous) => {
        const retained = new Map(
          [...previous].filter(([key]) => viewKeys.includes(key)),
        );
        return retained.size === previous.size ? previous : retained;
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [viewKeys]);
  const hasFilmRoll = !!filmRoll;
  useEffect(() => {
    if (!hasFilmRoll || !activePhotoId || !developed) return;
    const frame = requestAnimationFrame(() => {
      const { image } = developed;
      // Keep the crop in source coordinates so FilmRoll can apply orientation.
      const src = renderPhotoOverview(
        image,
        image,
        crop,
        originalOrientation,
        'image/webp',
      );
      if (!src) return;
      setRollThumbnails((previous) =>
        previous.get(activePhotoId) === src
          ? previous
          : new Map(previous).set(activePhotoId, src),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [hasFilmRoll, activePhotoId, developed, crop]);
  const exportFile = exportPhotos.find(({ id }) => id === activePhotoId)?.file;
  const exportQuality = exportFormat === 'jpg' ? jpegQuality / 100 : 1;
  const compression = exportFormat === 'tiff' ? tiffCompression : 'none';
  const exportMetadata = analogMetadata.enabled ? analogMetadata : undefined;
  const exportRequest = useMemo(
    () =>
      exportFile && {
        file: exportFile,
        format: exportFormat,
        quality: exportQuality,
        compression,
        adjustments,
        orientation,
        crop,
        metadata: exportMetadata,
      },
    [
      exportFile,
      exportFormat,
      exportQuality,
      compression,
      adjustments,
      orientation,
      crop,
      exportMetadata,
    ],
  );
  const [prepared, setPrepared] = useState<{
    request: NonNullable<typeof exportRequest>;
    blob?: Blob;
    error?: string;
  }>();
  useEffect(() => {
    if (!exportRequest || loading || batchBusy || rawDetailPending) return;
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
  }, [exportRequest, loading, batchBusy, rawDetailPending]);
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
            photo={output}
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
                      crops,
                      metadataByFrame,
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
            if (editingCrop || !pickingNeutral || !positive) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const localX = event.clientX - rect.left;
            const localY = event.clientY - rect.top;
            const u = (localX - x) / (output.width * scale);
            const v = (localY - y) / (output.height * scale);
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
            const radians = (cropAngle * Math.PI) / 180;
            const dx = (u - 0.5) * output.width;
            const dy = (v - 0.5) * output.height;
            const point = cropped
              ? {
                  x:
                    (cropCenterX +
                      dx * Math.cos(radians) -
                      dy * Math.sin(radians)) /
                    width,
                  y:
                    (cropCenterY +
                      dx * Math.sin(radians) +
                      dy * Math.cos(radians)) /
                    height,
                }
              : { x: u, y: v };
            if (point.x < 0 || point.x >= 1 || point.y < 0 || point.y >= 1)
              return;
            const source = unorientPoint(point, orientation);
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
              {(detailLoading === photo ||
                (view === 'positive' && rawDetailPending)) && (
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
                  <Layer ref={layer} listening={false}>
                    <Group
                      x={x}
                      y={y}
                      scaleX={scale}
                      scaleY={scale}
                      clipWidth={output.width}
                      clipHeight={output.height}
                    >
                      {cropped && (
                        <Rect
                          width={output.width}
                          height={output.height}
                          fill="black"
                        />
                      )}
                      <Group
                        x={cropped ? output.width / 2 : 0}
                        y={cropped ? output.height / 2 : 0}
                        rotation={cropped ? -cropAngle : 0}
                        offsetX={cropped ? cropCenterX : 0}
                        offsetY={cropped ? cropCenterY : 0}
                      >
                        <Rect width={width} height={height} fill={alphaMatte} />
                        <Group
                          x={width / 2}
                          y={height / 2}
                          scaleX={orientation.mirrored ? -1 : 1}
                        >
                          <Group rotation={orientation.quarterTurns * 90}>
                            <CanvasImage
                              image={displayImage}
                              x={-sourceDimensions.width / 2}
                              y={-sourceDimensions.height / 2}
                              width={sourceDimensions.width}
                              height={sourceDimensions.height}
                            />
                          </Group>
                        </Group>
                      </Group>
                    </Group>
                  </Layer>
                </Stage>
                {editingCrop && (
                  <CropOverlay
                    key={documentKey}
                    rect={displayCrop(editingCrop.rect)}
                    ratio={ratioFor(editingCrop)}
                    angle={editingCrop.angle * (orientation.mirrored ? -1 : 1)}
                    onRotate={(angle) =>
                      setCropDraft({
                        ...editingCrop,
                        angle: angle * (orientation.mirrored ? -1 : 1),
                      })
                    }
                    width={width * scale}
                    height={height * scale}
                    x={x}
                    y={y}
                    onChange={(rect) =>
                      setCropDraft({ ...editingCrop, rect: sourceCrop(rect) })
                    }
                  />
                )}
              </div>
            </>
          ) : (
            <EmptyPhotoCanvas
              {...{ loadingLabel, onCancelLoading, draggingPhoto }}
            />
          )}
        </div>
        {filmRoll?.(rollThumbnails)}
      </div>
      <ToolSidebar aria-label="Photo tools">
        <div className="min-h-0 flex-1 overflow-y-auto">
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
          <PhotoNavigator
            panMargin={0.25}
            photo={output}
            viewport={viewport}
            view={navigation.state.view}
            preview={
              cropped
                ? croppedOverview
                : (positive?.overviewUrl ?? thumbnail ?? '')
            }
            orientation={cropped ? undefined : orientation}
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
          {photo && (
            <SidebarSection
              id="orientation"
              title="Orientation"
              iconTone="position"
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
                      !!editingCrop ||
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
          {photo && (
            <SidebarSection
              id="crop"
              title="Crop"
              iconTone="sizing"
              icon={<Crop />}
              defaultOpen={false}
            >
              <Select
                aria-label="Crop aspect ratio"
                options={cropRatios}
                value={(editingCrop ?? crop).proportion}
                disabled={disabled}
                onValueChange={(proportion) =>
                  changeCropRatio({
                    ...(editingCrop ?? crop),
                    proportion,
                    swapped: false,
                  })
                }
              />
              <div className="mt-3">
                <NumberField
                  label="Angle"
                  unit="°"
                  min={-45}
                  max={45}
                  step={0.1}
                  value={
                    (editingCrop ?? crop).angle *
                    (orientation.mirrored ? -1 : 1)
                  }
                  disabled={disabled}
                  onValueChange={(angle) =>
                    setCropDraft({
                      ...(editingCrop ?? crop),
                      key: documentKey,
                      angle: angle * (orientation.mirrored ? -1 : 1),
                    })
                  }
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {editingCrop ? (
                  <>
                    <Button size="sm" onClick={() => saveCrop(editingCrop)}>
                      Done
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCropDraft(null)}
                    >
                      Cancel
                    </Button>
                    {!['free', 'original', '1:1'].includes(
                      editingCrop.proportion,
                    ) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          changeCropRatio({
                            ...editingCrop,
                            swapped: !editingCrop.swapped,
                          })
                        }
                      >
                        Swap aspect ratio
                      </Button>
                    )}
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={disabled}
                    onClick={() => {
                      setNeutralPicker(null);
                      setCropDraft({ ...crop, key: documentKey });
                    }}
                  >
                    Edit crop
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={disabled}
                  onClick={() => {
                    if (editingCrop)
                      setCropDraft({ ...defaultCrop, key: documentKey });
                    else saveCrop(defaultCrop);
                  }}
                >
                  Reset
                </Button>
              </div>
            </SidebarSection>
          )}
          <SidebarSection
            id="process"
            title="Inversion"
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
              {photo && (
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span>Reference Exponent</span>
                    <span className="tabular-nums text-content-secondary">
                      {adjustments.referenceExponent.toFixed(2)}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label="Reset reference exponent"
                      disabled={
                        view !== 'positive' ||
                        adjustments.referenceExponent ===
                          defaultNegativeAdjustments.referenceExponent
                      }
                      onClick={() =>
                        adjust({
                          referenceExponent:
                            defaultNegativeAdjustments.referenceExponent,
                        })
                      }
                    >
                      Reset
                    </Button>
                  </div>
                  <Slider
                    label="Reference Exponent"
                    valueText={adjustments.referenceExponent.toFixed(2)}
                    value={adjustments.referenceExponent}
                    min={0.5}
                    max={4}
                    step={0.05}
                    disabled={view !== 'positive'}
                    onValueChange={(referenceExponent) =>
                      adjust({ referenceExponent })
                    }
                  />
                </div>
              )}
              {view === 'positive' &&
                fullResult &&
                'error' in fullResult &&
                positive && (
                  <p role="status" className="text-xs text-content-secondary">
                    Full RAW detail is unavailable.
                  </p>
                )}
              {photo && view === 'positive' && !positive && (
                <p role="status" className="text-xs text-content-secondary">
                  {conversion && 'error' in conversion
                    ? conversion.error
                    : 'Converting negative…'}
                </p>
              )}
            </div>
          </SidebarSection>
          {photo &&
            adjustmentSections.map(({ title, icon: Icon, controls }) => (
              <SidebarSection
                key={title}
                id={title.toLowerCase()}
                title={title}
                iconTone={title === 'Tone' ? 'typography' : 'caption'}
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
          {photo && (
            <SidebarSection
              id="metadata"
              title="Metadata"
              icon={<Tags />}
              iconTone="caption"
              defaultOpen={false}
            >
              <Switch
                label="Override metadata"
                checked={analogMetadata.enabled}
                disabled={loading || exporting}
                onCheckedChange={(enabled) => updateAnalogMetadata({ enabled })}
              />
              {analogMetadata.enabled && (
                <div className="mt-3 space-y-3">
                  {analogMetadataFields.map(([key, label]) => (
                    <MetadataSuggestionField
                      key={key}
                      field={key}
                      label={label}
                      value={analogMetadata[key]}
                      disabled={loading || exporting}
                      onChange={(value) =>
                        updateAnalogMetadata({ [key]: value })
                      }
                    />
                  ))}
                  {nominalIso !== undefined && (
                    <p className="text-xs text-content-secondary">
                      ISO {nominalIso}
                    </p>
                  )}
                  <Field label="Date and time taken">
                    {(id) => (
                      <Input
                        id={id}
                        type="datetime-local"
                        value={analogMetadata.capturedAt}
                        disabled={loading || exporting}
                        onChange={(event) =>
                          updateAnalogMetadata({
                            capturedAt: event.currentTarget.value,
                          })
                        }
                      />
                    )}
                  </Field>
                  <Field label="Author">
                    {(id) => (
                      <Input
                        id={id}
                        value={analogMetadata.author}
                        disabled={loading || exporting}
                        onChange={(event) =>
                          updateAnalogMetadata({
                            author: event.currentTarget.value,
                          })
                        }
                      />
                    )}
                  </Field>
                </div>
              )}
            </SidebarSection>
          )}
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
                  !Object.entries(defaultNegativeAdjustments).some(
                    ([field, value]) =>
                      adjustments[field as keyof NegativeAdjustments] !== value,
                  )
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
