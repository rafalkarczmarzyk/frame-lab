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
  useCallback,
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
  Check,
  Contrast,
  CornerUpLeft,
  CornerUpRight,
  Crop,
  Download,
  Tags,
  FlipHorizontal2,
  FlipVertical2,
  Lightbulb,
  LoaderCircle,
  Palette,
  Pipette,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { Stage, Layer, Group, Rect, Image as CanvasImage } from 'react-konva';
import type Konva from 'konva';
import {
  EditorWorkspace,
  ToolSidebar,
  ToolSidebarFooter,
} from '@/components/layout/editor-workspace';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Select } from '@/components/ui/select';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { RangeField } from '@/components/ui/range-field';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { InlineInputGroup } from '@/components/ui/inline-input-group';
import { SplitButton } from '@/components/ui/split-button';
import {
  defaultNegativeAdjustments,
  snapshotColorSettings,
  type ColorSettings,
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
import { PhotoSettingsActions } from './photo-settings-actions';
import {
  defaultColorPreset,
  parseColorPreset,
} from '../../../../core/src/color-presets';
import { PresetLibraryControls } from '../presets/preset-controls';
import { ColorPresetStore } from '../presets/color-preset-store';
import type { FilmRollPhoto } from '@/components/ui/film-roll';
import { PhotoZoomSlider } from './photo-zoom-slider';
import { usePhotoView } from './use-photo-view';
import { fitScale } from './navigator-geometry';
import { useColorNegative } from './use-color-negative';
import { pickColorBalance, type ColorPickerMode } from './pick-color-balance';
import {
  photoExportName,
  renderPhotoExport,
  type PhotoExportFormat,
} from './export-photo';
import type { NegativeRollExportOptions } from './export-negative-roll';
import {
  defaultExportQuality,
  readExportQuality,
  storeExportQuality,
} from '@/lib/export-preferences';
import { platform } from '@/lib/platform';

const fitMargin = 16;
const pipetteCursor = `url("${new URL('./pipette-cursor.svg', import.meta.url).href}") 8 8, crosshair`;
const pickerButtonClassName =
  'size-9 min-w-0 rounded-full bg-button-secondary-base p-0 hover:bg-button-secondary-hover aria-pressed:outline-2 aria-pressed:outline-input-focus-ring';
const emptyDimensions = { width: 1000, height: 1000 };
const processes = [
  { value: 'color-negative', label: 'Color Negative' },
  { value: 'none', label: 'None' },
];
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
const orientationGroups = [
  {
    label: 'Rotate',
    actions: [
      ['left', 'CCW', 'Rotate left 90°', CornerUpLeft],
      ['right', 'CW', 'Rotate right 90°', CornerUpRight],
    ],
  },
  {
    label: 'Flip',
    actions: [
      ['horizontal', 'Horizontal', 'Flip horizontally', FlipVertical2],
      ['vertical', 'Vertical', 'Flip vertically', FlipHorizontal2],
    ],
  },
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
  presetToolbarHost,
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
  filmRoll?: (
    thumbnails: ReadonlyMap<string, string>,
    renderPhotoActions: (item: FilmRollPhoto) => ReactNode,
  ) => ReactNode;
  zoomHost?: HTMLElement | null;
  presetToolbarHost?: HTMLElement | null;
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
  const invert = process === 'color-negative';
  const [frameAdjustments, setFrameAdjustments] = useState(
    () => new Map<string, NegativeAdjustments>(),
  );
  const [colorPicker, setColorPicker] = useState<{
    documentKey: string;
    mode: ColorPickerMode;
  } | null>(null);
  const [colorPickerError, setColorPickerError] = useState('');
  const [filmBasePicker, setFilmBasePicker] = useState<string | null>(null);
  const [filmBaseError, setFilmBaseError] = useState('');
  const filmBaseRequest = useRef(0);
  const cancelFilmBasePicker = useCallback(() => {
    filmBaseRequest.current++;
    setFilmBasePicker(null);
    setFilmBaseError('');
  }, []);
  const pickingFilmBase = invert && !!photo && filmBasePicker === documentKey;
  useLayoutEffect(() => {
    return () => {
      filmBaseRequest.current++;
    };
  }, [documentKey]);
  useEffect(() => {
    if (!pickingFilmBase) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancelFilmBasePicker();
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [pickingFilmBase, cancelFilmBasePicker]);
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
  const adjustments: NegativeAdjustments =
    frameAdjustments.get(documentKey) ?? defaultNegativeAdjustments;
  const [presetPanelOpen, setPresetPanelOpen] = useState(false);
  const [presetPanelHost, setPresetPanelHost] = useState<HTMLDivElement | null>(
    null,
  );
  const [presetByFrame, setPresetByFrame] = useState(
    () => new Map<string, string>(),
  );
  const selectPreset = (id: string) => {
    setPresetByFrame((previous) =>
      new Map(
        [...previous].filter(([key]) => !viewKeys || viewKeys.includes(key)),
      ).set(documentKey, id),
    );
  };
  const [pendingRollPreviews, setPendingRollPreviews] = useState(
    () => new Set<string>(),
  );
  const [copiedSettings, setCopiedSettings] = useState<ColorSettings | null>(
    null,
  );
  const [settingsFeedback, setSettingsFeedback] = useState('');
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => () => clearTimeout(feedbackTimer.current), []);

  const showSettingsFeedback = (message: string) => {
    clearTimeout(feedbackTimer.current);
    setSettingsFeedback(message);
    feedbackTimer.current = setTimeout(() => setSettingsFeedback(''), 1800);
  };
  const adjust = (
    values: Partial<NegativeAdjustments>,
    targetId = documentKey,
  ) => {
    setFrameAdjustments((previous) => {
      const next = new Map(
        [...previous].filter(([key]) => !viewKeys || viewKeys.includes(key)),
      );
      next.set(targetId, {
        ...(previous.get(targetId) ?? defaultNegativeAdjustments),
        ...values,
      });
      return next;
    });
  };
  const settingsActions = (
    placement: 'sidebar' | 'film',
    id: string,
    name: string,
  ) => (
    <PhotoSettingsActions
      placement={placement}
      copied={copiedSettings !== null}
      disabled={loading || exporting}
      onCopy={() => {
        setCopiedSettings(
          snapshotColorSettings(
            frameAdjustments.get(id) ?? defaultNegativeAdjustments,
          ),
        );
        showSettingsFeedback(`Settings copied from ${name}.`);
      }}
      onPaste={() => {
        if (!copiedSettings) return;
        adjust(copiedSettings, id);
        if (id !== activePhotoId && invert)
          setPendingRollPreviews((previous) => new Set(previous).add(id));
        showSettingsFeedback(`Settings pasted to ${name}.`);
      }}
    />
  );
  const { result: conversion, requestFilmBase } = useColorNegative(
    invert ? photo?.sourceFile : undefined,
    adjustments,
  );
  const rawFile =
    photo?.sourceFile && /\.cr3$/iu.test(photo.sourceFile.name)
      ? photo.sourceFile
      : undefined;
  const { result: fullResult, requestFilmBase: requestFullFilmBase } =
    useColorNegative(
      invert && rawFile && conversion ? rawFile : undefined,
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
  const previewPositive =
    conversion && 'image' in conversion ? conversion : undefined;
  // Show a fresh draft while the full-resolution RAW render catches up.
  const previewHasCurrentBase =
    previewPositive &&
    previewPositive.adjustments.filmBase === adjustments.filmBase;
  const fullHasCurrentBase =
    fullPositive && fullPositive.adjustments.filmBase === adjustments.filmBase;
  const positive =
    previewHasCurrentBase && !fullHasCurrentBase
      ? previewPositive
      : (fullPositive ?? previewPositive);
  const rawDetailPending = invert && !!rawFile && !fullResult;
  const activeColorPicker =
    colorPicker?.documentKey === documentKey && positive
      ? colorPicker.mode
      : null;
  useEffect(() => storeExportQuality(jpegQuality), [jpegQuality]);
  useEffect(() => {
    if (!activeColorPicker) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setColorPicker(null);
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [activeColorPicker]);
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
    photo?.rawDimensions ??
    fullDimensions ??
    photo?.document.photo.dimensions ??
    emptyDimensions;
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
    fitMargin,
    panMargin: 0.25,
    host,
    photo: output,
    viewport,
    documentKey,
    disabled:
      disabled || pickingFilmBase || (!!activeColorPicker && !editingCrop),
    liveKeys: viewKeys,
    orientation,
  });
  const { scale, x, y } = navigation.state.view;
  const fit = navigation.state.setting === 'fit';
  const pixelRatio = navigation.pixelRatio;
  useEffect(() => {
    if (
      !invert &&
      photo?.embeddedPreview &&
      ready &&
      !loading &&
      !detailLoading
    ) {
      onRequestPhotoDetail?.(photo);
    }
  }, [invert, photo, ready, loading, detailLoading, onRequestPhotoDetail]);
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
  const displayImage = invert ? positive?.image : image;
  const displayCropTransform = cropped && !pickingFilmBase;
  const displaySize = pickingFilmBase ? dimensions : output;
  const displayScale = pickingFilmBase
    ? fitScale(dimensions, viewport, fitMargin)
    : scale;
  const displayX = pickingFilmBase
    ? (viewport.width - width * displayScale) / 2
    : x;
  const displayY = pickingFilmBase
    ? (viewport.height - height * displayScale) / 2
    : y;
  const [croppedOverview, setCroppedOverview] = useState('');
  const overviewSource = invert
    ? positive?.image
    : (photo?.previewImage ?? photo?.image);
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
    if (!hasFilmRoll || !activePhotoId || !overviewSource) return;
    const frame = requestAnimationFrame(() => {
      // Keep the crop in source coordinates so FilmRoll can apply orientation.
      const src = renderPhotoOverview(
        overviewSource,
        overviewSource,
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
  }, [hasFilmRoll, activePhotoId, overviewSource, crop]);
  const nextRollPreview = pendingRollPreviews.values().next().value;
  const rollPreviewFile =
    invert && nextRollPreview !== activePhotoId
      ? exportPhotos.find(({ id }) => id === nextRollPreview)?.file
      : undefined;
  const rollPreviewAdjustments =
    (nextRollPreview && frameAdjustments.get(nextRollPreview)) ||
    defaultNegativeAdjustments;
  const { result: rollPreview } = useColorNegative(
    rollPreviewFile,
    rollPreviewAdjustments,
  );
  const rollPreviewCrop =
    (nextRollPreview && crops.get(nextRollPreview)) || defaultCrop;
  useEffect(() => {
    if (!nextRollPreview || (rollPreviewFile && !rollPreview)) return;
    if (
      rollPreview &&
      'image' in rollPreview &&
      rollPreview.adjustments !== rollPreviewAdjustments
    )
      return;

    const frame = requestAnimationFrame(() => {
      if (rollPreviewFile && rollPreview && 'image' in rollPreview) {
        const src = renderPhotoOverview(
          rollPreview.image,
          rollPreview.image,
          rollPreviewCrop,
          originalOrientation,
          'image/webp',
        );
        if (src)
          setRollThumbnails((previous) =>
            new Map(previous).set(nextRollPreview, src),
          );
      }
      setPendingRollPreviews((previous) => {
        const next = new Set(previous);
        next.delete(nextRollPreview);
        return next;
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [
    nextRollPreview,
    rollPreviewFile,
    rollPreview,
    rollPreviewAdjustments,
    rollPreviewCrop,
  ]);

  const exportFile = exportPhotos.find(({ id }) => id === activePhotoId)?.file;
  const exportQuality = exportFormat === 'jpg' ? jpegQuality / 100 : 1;
  const compression = exportFormat === 'tiff' ? tiffCompression : 'none';
  const exportMetadata = analogMetadata.enabled ? analogMetadata : undefined;
  const exportRequest = useMemo(
    () =>
      exportFile && {
        file: exportFile,
        invert,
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
      invert,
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
        photoExportName(exportFile.name, exportFormat, invert),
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
            fitMargin={fitMargin}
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
                      invert,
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
          style={{
            cursor:
              activeColorPicker || pickingFilmBase
                ? pipetteCursor
                : navigation.cursor,
          }}
          onClick={(event) => {
            if (editingCrop || (!pickingFilmBase && !activeColorPicker)) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const localX = event.clientX - rect.left;
            const localY = event.clientY - rect.top;
            const u = (localX - displayX) / (displaySize.width * displayScale);
            const v = (localY - displayY) / (displaySize.height * displayScale);
            if (
              localX < 0 ||
              localY < 0 ||
              localX >= viewport.width ||
              localY >= viewport.height ||
              u < 0 ||
              v < 0 ||
              u >= 1 ||
              v >= 1
            ) {
              if (pickingFilmBase) {
                setFilmBaseError(
                  'Click inside the scan on the unexposed film edge.',
                );
              } else {
                setColorPickerError(
                  'Click inside the photo to sample a color.',
                );
              }
              return;
            }
            if (pickingFilmBase) {
              const point = unorientPoint({ x: u, y: v }, orientation);
              const requestId = filmBaseRequest.current + 1;
              const sample = fullPositive
                ? requestFullFilmBase
                : requestFilmBase;
              if (
                sample(point, (filmBase) => {
                  if (filmBaseRequest.current !== requestId) return;
                  if (!filmBase) {
                    setFilmBaseError(
                      'Could not sample that area. Choose a clean, evenly lit film edge away from holes and markings.',
                    );
                    return;
                  }
                  adjust({ filmBase });
                  setFilmBaseError('');
                })
              ) {
                filmBaseRequest.current = requestId;
                setFilmBaseError('');
              }
              return;
            }
            if (!activeColorPicker || !positive) return;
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
            if (point.x < 0 || point.x >= 1 || point.y < 0 || point.y >= 1) {
              setColorPickerError('Click inside the photo to sample a color.');
              return;
            }
            const source = unorientPoint(point, orientation);
            const sampled = pickColorBalance(
              positive.image,
              source.x * positive.image.width,
              source.y * positive.image.height,
              positive.adjustments,
              activeColorPicker,
            );
            if (!sampled) {
              setColorPickerError(
                activeColorPicker === 'skin-tone'
                  ? 'Could not sample that point. Try an evenly lit area of skin.'
                  : 'Could not sample that point. Try a neutral gray area with visible detail.',
              );
              return;
            }
            adjust(sampled);
            setColorPickerError('');
          }}
          className="relative flex min-h-[40vh] min-w-0 flex-1 flex-col overflow-hidden outline-none md:min-h-0"
        >
          {settingsFeedback && (
            <div
              className="photo-settings-feedback"
              role="status"
              aria-live="polite"
            >
              <div className="settings-feedback-toast flex items-center gap-3 text-2xl font-medium">
                <Check className="size-6 shrink-0" aria-hidden="true" />
                <span>{settingsFeedback}</span>
              </div>
            </div>
          )}
          {photo ? (
            <>
              {(detailLoading === photo || rawDetailPending) && (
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
                      x={displayX}
                      y={displayY}
                      scaleX={displayScale}
                      scaleY={displayScale}
                      clipWidth={displaySize.width}
                      clipHeight={displaySize.height}
                    >
                      {displayCropTransform && (
                        <Rect
                          width={output.width}
                          height={output.height}
                          fill="black"
                        />
                      )}
                      <Group
                        x={displayCropTransform ? output.width / 2 : 0}
                        y={displayCropTransform ? output.height / 2 : 0}
                        rotation={displayCropTransform ? -cropAngle : 0}
                        offsetX={displayCropTransform ? cropCenterX : 0}
                        offsetY={displayCropTransform ? cropCenterY : 0}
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
        {filmRoll?.(rollThumbnails, (item) =>
          settingsActions('film', item.id, item.name),
        )}
      </div>
      {presetPanelOpen && (
        <div
          ref={setPresetPanelHost}
          className="max-h-[40vh] w-full shrink-0 md:max-h-none md:w-80"
        />
      )}
      <PresetLibraryControls
        subject="color settings"
        builtinPresets={[defaultColorPreset]}
        createCollection={() => new ColorPresetStore()}
        toolbarHost={presetToolbarHost ?? null}
        panelHost={presetPanelHost}
        onBrowse={() => setPresetPanelOpen(true)}
        onClose={() => setPresetPanelOpen(false)}
        selectedPresetId={
          presetByFrame.get(documentKey) ?? defaultColorPreset.id
        }
        onSelectedPresetChange={selectPreset}
        capture={(id, name) => ({
          id,
          name,
          settings: snapshotColorSettings(adjustments),
        })}
        duplicate={(id, name, source) => ({ ...source, id, name })}
        parse={parseColorPreset}
        isModified={(preset) =>
          !!preset &&
          Object.keys(preset.settings).some((key) => {
            const field = key as keyof ColorSettings;
            return preset.settings[field] !== adjustments[field];
          })
        }
        disabled={!activePhotoId || loading || exporting}
        onApply={(preset) => {
          adjust(preset.settings);
          selectPreset(preset.id);
        }}
      />
      <ToolSidebar aria-label="Photo tools">
        <div
          className={
            photo && activePhotoId
              ? 'min-h-0 flex-1 overflow-y-auto pb-20'
              : 'min-h-0 flex-1 overflow-y-auto'
          }
        >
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
            fitMargin={fitMargin}
            photo={output}
            viewport={viewport}
            view={navigation.state.view}
            preview={
              cropped
                ? croppedOverview
                : ((invert ? positive?.overviewUrl : thumbnail) ?? '')
            }
            orientation={cropped ? undefined : orientation}
            mode={fit ? 'fit' : 'manual'}
            status={
              loading
                ? 'busy'
                : !photo
                  ? 'empty'
                  : disabled ||
                      pickingFilmBase ||
                      !thumbnail ||
                      (invert && !positive)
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
              <div className="space-y-2">
                {orientationGroups.map(({ label, actions }) => (
                  <div key={label} className="space-y-1">
                    <div className="text-xs text-content-secondary">
                      {label}
                    </div>
                    <InlineInputGroup
                      label={label}
                      className="control-segments"
                    >
                      {actions.map(([action, text, description, Icon]) => (
                        <Button
                          key={action}
                          variant="segment"
                          className="min-w-0 flex-1"
                          title={description}
                          aria-label={description}
                          icon={<Icon aria-hidden="true" />}
                          disabled={!!editingCrop || !onOrientPhoto || loading}
                          onClick={() => onOrientPhoto?.(action)}
                        >
                          {text}
                        </Button>
                      ))}
                    </InlineInputGroup>
                  </div>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  aria-label="Reset orientation"
                  icon={<RotateCcw aria-hidden="true" />}
                  disabled={
                    !!editingCrop ||
                    !onOrientPhoto ||
                    loading ||
                    (!orientation.quarterTurns && !orientation.mirrored)
                  }
                  onClick={() => onOrientPhoto?.('reset')}
                >
                  Reset
                </Button>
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
                    icon={<Crop aria-hidden="true" />}
                    disabled={disabled || pickingFilmBase}
                    onClick={() => {
                      setColorPicker(null);
                      setCropDraft({ ...crop, key: documentKey });
                    }}
                  >
                    Edit crop
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  icon={<RotateCcw aria-hidden="true" />}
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
            icon={<Lightbulb />}
            iconTone="primary"
          >
            <div className="space-y-2">
              <Select
                aria-label="Process"
                options={processes}
                value={process}
                onValueChange={(next) => {
                  if (next === process) return;
                  setProcess(next);
                  setColorPicker(null);
                  cancelFilmBasePicker();
                  setRollThumbnails(new Map());
                }}
              />
              {photo && invert && (
                <div className="space-y-2 pb-1">
                  <div className="flex flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <IconButton
                        label="Pick film base"
                        tooltip={false}
                        className={pickerButtonClassName}
                        aria-pressed={pickingFilmBase}
                        disabled={disabled || !!editingCrop || !positive}
                        onClick={() => {
                          if (pickingFilmBase) {
                            cancelFilmBasePicker();
                            return;
                          }
                          setColorPicker(null);
                          setFilmBaseError('');
                          setFilmBasePicker(documentKey);
                        }}
                      >
                        {!pickingFilmBase && <Pipette aria-hidden="true" />}
                      </IconButton>
                      <span className="text-xs">Pick film base</span>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1 px-2 text-xs"
                      disabled={disabled || !adjustments.filmBase}
                      onClick={() => {
                        filmBaseRequest.current++;
                        setFilmBaseError('');
                        adjust({ filmBase: undefined });
                      }}
                    >
                      Clear sample
                    </Button>
                  </div>
                  {pickingFilmBase && filmBaseError ? (
                    <p role="alert" className="text-xs text-notice-error">
                      {filmBaseError}
                    </p>
                  ) : (
                    <p role="status" className="text-xs text-content-secondary">
                      {adjustments.filmBase ? 'Sampled' : 'Auto'}
                      {pickingFilmBase &&
                        (adjustments.filmBase
                          ? ' · Pick another point or click the empty circle to finish.'
                          : ' · Click a clean, unexposed area of the film edge.')}
                    </p>
                  )}
                </div>
              )}
              {photo && invert && (
                <div>
                  <p className="text-xs">Reference Exponent</p>
                  <RangeField
                    label="Reference Exponent"
                    resetValue={defaultNegativeAdjustments.referenceExponent}
                    valueText={adjustments.referenceExponent.toFixed(2)}
                    value={adjustments.referenceExponent}
                    min={0.5}
                    sliderMax={5}
                    max={12}
                    step={0.05}
                    onValueChange={(referenceExponent) =>
                      adjust({ referenceExponent })
                    }
                  />
                </div>
              )}
              {fullResult && 'error' in fullResult && positive && (
                <p role="status" className="text-xs text-content-secondary">
                  Full RAW detail is unavailable.
                </p>
              )}
              {photo && invert && !positive && (
                <p role="status" className="text-xs text-content-secondary">
                  {conversion && 'error' in conversion
                    ? conversion.error
                    : 'Converting negative…'}
                </p>
              )}
              {photo && invert && (
                <Button
                  size="sm"
                  variant="outline"
                  icon={<RotateCcw aria-hidden="true" />}
                  aria-label="Reset inversion adjustments"
                  disabled={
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
              )}
            </div>
          </SidebarSection>
          {photo &&
            invert &&
            adjustmentSections.map(({ title, icon: Icon, controls }) => (
              <SidebarSection
                key={title}
                id={title.toLowerCase()}
                title={title}
                iconTone={title === 'Tone' ? 'typography' : 'caption'}
                icon={<Icon />}
              >
                {title === 'Color' && (
                  <div className="mb-3 space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          ['neutral', 'Pick neutral'],
                          ['skin-tone', 'Pick skin tone'],
                        ] as const
                      ).map(([mode, label]) => (
                        <div key={mode} className="flex items-center gap-2">
                          <IconButton
                            label={label}
                            tooltip={false}
                            className={pickerButtonClassName}
                            aria-pressed={activeColorPicker === mode}
                            disabled={!positive}
                            onClick={() => {
                              cancelFilmBasePicker();
                              setColorPickerError('');
                              setColorPicker(
                                activeColorPicker === mode
                                  ? null
                                  : { documentKey, mode },
                              );
                            }}
                          >
                            {activeColorPicker !== mode && (
                              <Pipette aria-hidden="true" />
                            )}
                          </IconButton>
                          <span className="text-xs">{label}</span>
                        </div>
                      ))}
                    </div>
                    {activeColorPicker &&
                      (colorPickerError ? (
                        <p role="alert" className="text-xs text-notice-error">
                          {colorPickerError}
                        </p>
                      ) : (
                        <p
                          role="status"
                          className="text-xs text-content-secondary"
                        >
                          {activeColorPicker === 'skin-tone'
                            ? 'Click an evenly lit area of skin in the positive.'
                            : 'Click a neutral gray area in the positive.'}
                        </p>
                      ))}
                  </div>
                )}
                {controls.map(([field, label]) => {
                  const exposure = field === 'exposure';
                  const value = adjustments[field];
                  const formatted = `${value > 0 ? '+' : ''}${exposure ? value.toFixed(2) : value}${exposure ? ' EV' : ''}`;
                  return (
                    <div key={field}>
                      <p className="text-xs">{label}</p>
                      <RangeField
                        label={label}
                        valueText={formatted}
                        unit={exposure ? 'EV' : undefined}
                        resetValue={defaultNegativeAdjustments[field]}
                        value={value}
                        min={exposure ? -4 : -100}
                        max={exposure ? 4 : 100}
                        step={exposure ? 0.05 : 1}
                        onValueChange={(next) => adjust({ [field]: next })}
                      />
                    </div>
                  );
                })}
                <div className="mt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<RotateCcw aria-hidden="true" />}
                    aria-label={`Reset ${title.toLowerCase()} adjustments`}
                    disabled={controls.every(
                      ([field]) =>
                        adjustments[field] ===
                        defaultNegativeAdjustments[field],
                    )}
                    onClick={() =>
                      adjust(
                        Object.fromEntries(
                          controls.map(([field]) => [
                            field,
                            defaultNegativeAdjustments[field],
                          ]),
                        ),
                      )
                    }
                  >
                    Reset
                  </Button>
                </div>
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
                    <RangeField
                      id="negative-jpeg-quality"
                      label="JPEG quality"
                      unit="%"
                      resetValue={defaultExportQuality}
                      min={1}
                      max={100}
                      step={1}
                      value={jpegQuality}
                      onValueChange={(value) =>
                        setJpegQuality(Math.round(value))
                      }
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
          {photo && invert && (
            <div className="mx-3 mb-3 flex justify-end">
              <Button
                size="sm"
                variant="outline"
                disabled={
                  !Object.entries(defaultNegativeAdjustments).some(
                    ([field, value]) =>
                      adjustments[field as keyof NegativeAdjustments] !== value,
                  )
                }
                onClick={() => adjust(defaultNegativeAdjustments)}
              >
                Reset adjustments
              </Button>
            </div>
          )}
        </div>
        {photo && activePhotoId && (
          <ToolSidebarFooter aria-label="Photo settings actions">
            {settingsActions(
              'sidebar',
              activePhotoId,
              photo.document.photo.name,
            )}
          </ToolSidebarFooter>
        )}
      </ToolSidebar>
    </EditorWorkspace>
  );
}
