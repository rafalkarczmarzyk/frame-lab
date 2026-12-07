import { readRawEmbeddedPreview } from './raw-embedded-preview';
import {
  defaultRawDecoder,
  rawBaselineRange,
} from '../../../../core/src/raw-preview-match';
import {
  AppNotification,
  AppNotificationStack,
} from '@/components/ui/app-notification';
import { AppMenu } from '@/components/layout/app-menu';
import {
  type useFrameEdits,
  defaultCrop,
  type CropSettings,
} from './use-frame-edits';
import { useColorNegative } from './use-color-negative';
import { useNegativePreview } from './use-negative-preview';
import { formatBytes } from '@/lib/format-bytes';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { filmIso } from './analog-export-metadata';
import { MetadataSuggestionField } from './metadata-suggestion-field';
import { Switch } from '@/components/ui/switch';
import { NumberField } from '@/components/ui/number-field';
import { Tooltip } from '@/components/ui/tooltip';
import { RangeSlider } from '@/components/ui/range-slider';
import {
  fullCrop,
  mapCrop,
  orientedCropGeometry,
  type CropRect,
  type FrameCrop,
} from '../../../../core/src/frame-crop';
import { renderPhotoOverview } from './render-photo-overview';
import {
  cropFromPreview,
  previewCrop,
  type CropPreviewAnchor,
} from './crop-preview';
import { CropOverlay } from './crop-overlay';
import type {
  AutoEnablePhotoModule,
  PhotoModule,
} from '../../../../core/src/photo-modules';
import { VignetteGuides, type VignetteControl } from './vignette-guides';
import {
  vignetteRange,
  type VignetteCorrection,
} from '../../../../core/src/vignette';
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
  ChartNoAxesColumn,
  Aperture,
  Check,
  CircleAlert,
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
  Pipette,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { adjustmentSections } from './adjustment-sections';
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
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { IconButton } from '@/components/ui/icon-button';
import { InlineInputGroup } from '@/components/ui/inline-input-group';
import { SplitButton } from '@/components/ui/split-button';
import {
  type ColorPickerMode,
  defaultNegativeAdjustments,
  defaultAnalysisArea,
  adjustmentAnalysis,
  effectiveTonalRange,
  linearScanLevels,
  minimumTonalSpan,
  decodeInputLevel,
  encodeInputLevel,
  inputLevelMax,
  midtoneGammaRange,
  inversionRatio,
  type NeutralPoint,
  snapshotColorSettings,
  type ColorSettings,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import {
  changeOrientation,
  originalOrientation,
  orientationFlips,
  orientedSize,
  orientPoint,
  unorientPoint,
  type OrientationAction,
  type PhotoOrientation,
} from '../../../../core/src/photo-orientation';
import { PhotoIcon } from '@/components/icons/photo-icon';
import { EmptyPhotoCanvas } from './empty-workspace';
import { isRawSource, type LoadedPhoto } from './load-photo';
import {
  copySettingsSnapshot,
  type CopiedPhotoSettings,
  type CopySetting,
} from './copy-photo-settings';
import { PhotoDropOverlay } from './photo-drop-overlay';
import { PhotoLoadingIndicator } from './photo-loading-indicator';
import { PhotoNavigator } from './photo-navigator';
import { platform } from '@/lib/platform';
import { HistoryControls } from './history-controls';
import { PhotoHistogram, TonalInputHistogram } from './photo-histogram';
import { PhotoSettingsActions } from './photo-settings-actions';
import { CopySettingsDialog } from './copy-settings-dialog';
import {
  defaultColorPreset,
  parseColorPreset,
} from '../../../../core/src/color-presets';
import { PresetLibraryControls } from '../presets/preset-controls';
import { ColorPresetStore } from '../presets/color-preset-store';
import type { FilmRollPhoto } from '@/components/ui/film-roll';
import { PhotoZoomSlider } from './photo-zoom-slider';
import { usePhotoView } from './use-photo-view';
import { useRollThumbnails, type RollThumbnail } from './use-roll-thumbnails';
import type { PhotoExportFormat } from './export-photo';
import { usePhotoExport } from './use-photo-export';
import type { NegativeRollExportOptions } from './export-negative-roll';
import { defaultExportQuality } from '@/lib/export-preferences';
import pipetteCursorSvg from './pipette-cursor.svg?raw';

const fitMargin = 16;
const defaultVignette: VignetteCorrection = {
  bounds: { rect: fullCrop, angle: 0 },
  amount: 0,
  startRadius: 50,
  fullStrengthRadius: 100,
};
const vignetteControls = [
  ['amount', 'Amount', 'EV'],
  ['startRadius', 'Start Radius', '%'],
  ['fullStrengthRadius', 'Full Strength Radius', '%'],
] as const;
const pipetteCursor = `url("${new URL('./pipette-cursor.svg', import.meta.url).href}") 8 8, crosshair`;
const neutralSampleCursors = [
  'M25 4l2-2v7m-2 0h4',
  'M24 4l2-2h2l1 1v2l-5 3v1h5',
].map((digit) => {
  const svg = pipetteCursorSvg
    .replace('width="32"', 'width="38"')
    .replace('viewBox="0 0 32 32"', 'viewBox="0 0 38 32"')
    .replace(
      '</svg>',
      `<g transform="translate(6 0)"><path d="${digit}" stroke="black" stroke-width="3"/><path d="${digit}" stroke="white"/></g></svg>`,
    );
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 8 8, crosshair`;
});
const pickerButtonClassName =
  'size-9 min-w-0 rounded-full bg-button-secondary-base p-0 hover:bg-button-secondary-hover aria-pressed:outline-2 aria-pressed:outline-input-focus-ring';
const emptyDimensions = { width: 1000, height: 1000 };
const processOptions = [{ value: 'color-negative', label: 'Color Negative' }];
const analogMetadataFields = [
  ['camera', 'Camera'],
  ['lens', 'Lens'],
  ['film', 'Film'],
] as const;
const cropRatios = [
  { value: 'free', label: 'Free' },
  { value: 'original', label: 'Original' },
  ...['1:1', '3:2', '4:3', '4:5', '16:9'].map((value) => ({
    value,
    label: value,
  })),
];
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

export interface PhotoFeedback {
  message: string;
  tone: 'success' | 'error';
  revision: number;
}

export function NegativeWorkspace({
  photo,
  thumbnail,
  documentKey,
  viewKeys,
  filmRoll,
  photoFeedback,
  showPhotoFeedback,
  zoomHost,
  historyHost,
  editMenuHost,
  presetToolbarHost,
  loading = false,
  loadingLabel,
  onCancelLoading,
  draggingPhoto = false,
  onPreviewReady,
  onRequestPhotoDetail,
  detailLoading,
  orientation = originalOrientation,
  edits,
  editActions,
  canClearEdits,
  onClearEdits,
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
  photoFeedback?: PhotoFeedback;
  showPhotoFeedback(message: string, tone?: PhotoFeedback['tone']): void;
  filmRoll?: (
    thumbnails: ReadonlyMap<string, RollThumbnail>,
    renderPhotoActions: (item: FilmRollPhoto) => ReactNode,
  ) => ReactNode;
  zoomHost?: HTMLElement | null;
  historyHost?: HTMLElement | null;
  editMenuHost?: HTMLElement | null;
  presetToolbarHost?: HTMLElement | null;
  loading?: boolean;
  loadingLabel?: string;
  onCancelLoading?: () => void;
  draggingPhoto?: boolean;
  onPreviewReady?: (photo: LoadedPhoto) => void;
  onRequestPhotoDetail?: (photo: LoadedPhoto) => void;
  detailLoading?: LoadedPhoto | null;
  orientation?: PhotoOrientation;
  edits: ReturnType<typeof useFrameEdits>;
  editActions?: ReactNode;
  canClearEdits: boolean;
  onClearEdits(): void;
  exportPhotos?: readonly {
    id: string;
    file: File;
    thumbnailUrl?: string;
    thumbnailFailed?: boolean;
    mayHaveTransparency?: boolean;
    photo?: { dimensions: { width: number; height: number } };
    rawDimensions?: { width: number; height: number };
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
  const [histogramVisible, setHistogramVisible] = useState(false);
  const [resetAdjustmentsKey, setResetAdjustmentsKey] = useState<string | null>(
    null,
  );
  const histogramId = useId();
  const {
    process,
    setProcess,
    snapshot,
    renderAdjustmentsByFrame,
    renderAdjustments,
    disabledModules,
    setModuleEnabled,
    adjustments,
    crops,
    crop,
    savedCrop,
    savedOrientation,
    setCrop,
    analogMetadata,
    metadataByFrame,
    updateAnalogMetadata,
    presetId,
    selectPreset,
    adjust,
    pasteSettings,
    orient,
    historyStatus,
    restoreHistory,
    beginEdit,
    commitEdit,
    cancelEdit,
  } = edits;
  const negativeConversion = !renderAdjustments.bypassInversion;
  const editInteraction = (label: string) => ({
    begin: () => beginEdit(label),
    commit: commitEdit,
    cancel: cancelEdit,
  });
  const flips = orientationFlips(savedOrientation);
  const orientPhoto = (action: OrientationAction) => {
    const label =
      action === 'reset'
        ? 'Reset orientation'
        : action === 'left' || action === 'right'
          ? 'Rotate'
          : 'Flip';
    orient(changeOrientation(savedOrientation, action), label);
  };
  const [colorPicker, setColorPicker] = useState<{
    documentKey: string;
    mode: ColorPickerMode;
  } | null>(null);
  const [filmBasePicker, setFilmBasePicker] = useState<string | null>(null);
  const cancelFilmBasePicker = useCallback(() => setFilmBasePicker(null), []);
  const pickingFilmBase = !!photo && filmBasePicker === documentKey;
  useEffect(() => {
    if (!pickingFilmBase) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancelFilmBasePicker();
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [pickingFilmBase, cancelFilmBasePicker]);
  const compressionId = useId();
  const {
    format: exportFormat,
    setFormat: setExportFormat,
    jpegQuality,
    setJpegQuality,
    tiffCompression,
    setTiffCompression,
    exporting,
    exportCurrent,
  } = usePhotoExport(batchBusy, loading, onExportError);
  const exportTarget = document.getElementById('export-actions');
  const nominalIso = filmIso(analogMetadata.film);
  const [presetPanelOpen, setPresetPanelOpen] = useState(false);
  const [presetPanelHost, setPresetPanelHost] = useState<HTMLDivElement | null>(
    null,
  );
  const [copySource, setCopySource] = useState<{
    name: string;
    settings: ReturnType<typeof copySettingsSnapshot>;
    disabledModules: readonly AutoEnablePhotoModule[];
    rawSource: boolean;
    sampleControlled: readonly CopySetting[];
  } | null>(null);
  const [copiedSettings, setCopiedSettings] =
    useState<CopiedPhotoSettings | null>(null);
  const isRawFrame = (id: string) => {
    const file = exportPhotos.find((frame) => frame.id === id)?.file;
    return !!file && isRawSource(file);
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
        const source = snapshot(id);
        setCopySource({
          name,
          settings: copySettingsSnapshot(source),
          disabledModules: [
            ...(source.disabledModules ?? []),
            ...(source.metadata?.enabled ? [] : (['metadata'] as const)),
          ],
          rawSource: isRawFrame(id),
          sampleControlled: [
            ...(source.adjustments?.colorSample
              ? (['temperature', 'tint'] as const)
              : []),
            ...(source.adjustments?.neutralPoints
              ? (['redRatio', 'blueRatio'] as const)
              : []),
          ],
        });
      }}
      onPaste={() => {
        if (!copiedSettings) return;
        if (pasteSettings(id, copiedSettings, isRawFrame(id))) {
          showPhotoFeedback(`Settings pasted to ${name}.`);
        } else {
          showPhotoFeedback(
            'The copied RAW Decoder settings require a RAW photo.',
            'error',
          );
        }
      }}
    />
  );
  const {
    rawFile,
    conversion,
    fullResult,
    fullDimensions,
    previewPositive,
    scanHistogram,
    positive,
    rawDetailPending,
    detailFile,
    setDetailFile,
  } = useNegativePreview(photo, exportPhotos, renderAdjustments);
  const embeddedPreviewType =
    photo?.embeddedPreviewType ?? previewPositive?.embeddedPreviewType;
  const embeddedIsJpeg = embeddedPreviewType === 'image/jpeg';
  const embeddedLabel = embeddedIsJpeg ? 'Embedded JPG' : 'Embedded Preview';
  const embeddedSideLabel = embeddedIsJpeg ? 'JPG' : 'Preview';
  const [comparisonFile, setComparisonFile] = useState<File>();
  const [comparisonSplit, setComparisonSplit] = useState(50);
  const [draggingComparison, setDraggingComparison] = useState(false);
  const [comparisonBitmap, setComparisonBitmap] = useState<{
    file: File;
    image: ImageBitmap;
  }>();
  const compareRequested =
    !!rawFile && comparisonFile === rawFile && !!embeddedPreviewType;
  const embeddedJpeg = photo?.embeddedPreview
    ? photo.image
    : comparisonBitmap?.file === rawFile
      ? comparisonBitmap?.image
      : undefined;
  useEffect(() => {
    if (!compareRequested || !rawFile || photo?.embeddedPreview) return;
    let active = true;
    let bitmap: ImageBitmap | undefined;
    void readRawEmbeddedPreview(rawFile)
      .then(async (reference) => {
        if (!active) return;
        if (!reference) throw Error('The embedded preview is unavailable.');
        bitmap = await createImageBitmap(reference.image);
        if (active) setComparisonBitmap({ file: rawFile, image: bitmap });
        else bitmap.close();
      })
      .catch(() => {
        if (active) setComparisonFile(undefined);
      });
    return () => {
      active = false;
      bitmap?.close();
      setComparisonBitmap(undefined);
    };
  }, [compareRequested, rawFile, photo?.embeddedPreview]);
  const rawDecoder = adjustments.rawDecoder ?? defaultRawDecoder;
  const comparisonAdjustments = useMemo(
    () => ({
      ...defaultNegativeAdjustments,
      bypassInversion: true,
      rawDecoder,
    }),
    [rawDecoder],
  );
  const { result: comparisonResult } = useColorNegative(
    compareRequested ? rawFile : undefined,
    comparisonAdjustments,
  );
  const comparisonRaw =
    comparisonResult && 'image' in comparisonResult
      ? comparisonResult
      : undefined;
  const decoderPreview = compareRequested ? comparisonRaw : previewPositive;
  const { filmBasePoint, referenceExponent } = adjustments;
  const neutralPickerScope = useMemo(
    () => ({
      documentKey,
      filmBasePoint,
      referenceExponent,
      negativeConversion,
      crop,
      orientation,
    }),
    [
      documentKey,
      filmBasePoint,
      referenceExponent,
      negativeConversion,
      crop,
      orientation,
    ],
  );
  type NeutralPicker = {
    first?: NeutralPoint;
  };
  const [neutralSelection, setNeutralSelection] = useState<{
    scope: typeof neutralPickerScope;
    picker: NeutralPicker;
  }>();
  const neutralPicker =
    neutralSelection?.scope === neutralPickerScope
      ? neutralSelection.picker
      : undefined;
  const setNeutralPicker = (picker: NeutralPicker) =>
    setNeutralSelection({ scope: neutralPickerScope, picker });
  const cancelNeutralPicker = useCallback(
    () => setNeutralSelection(undefined),
    [],
  );
  useEffect(() => {
    if (!neutralPicker) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancelNeutralPicker();
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [neutralPicker, cancelNeutralPicker]);
  const automaticLevels = renderAdjustments.bypassInversion
    ? linearScanLevels
    : (adjustmentAnalysis(adjustments) ??
      (previewPositive?.adjustments.filmBase === adjustments.filmBase
        ? previewPositive?.defaultAnalysis
        : undefined));
  const tonalRange =
    automaticLevels && effectiveTonalRange(automaticLevels, adjustments);
  const midtoneGamma = adjustments.midtoneGamma ?? 1;
  const setTonalPoint = (endpoint: 'black' | 'white', level: number) => {
    if (!automaticLevels || !tonalRange) return;
    const field = endpoint === 'black' ? 'blackPoint' : 'whitePoint';
    const point = decodeInputLevel(level);
    const bounded =
      endpoint === 'black'
        ? Math.min(point, Math.max(0, tonalRange.white - minimumTonalSpan))
        : Math.max(point, tonalRange.black + minimumTonalSpan);
    if (bounded === tonalRange[endpoint]) return;
    adjust(
      {
        [field]: bounded,
      },
      documentKey,
      endpoint === 'black' ? 'Black point' : 'White point',
    );
  };
  const setMidtoneGamma = (value: number) => {
    const gamma = Math.max(
      midtoneGammaRange.min,
      Math.min(midtoneGammaRange.max, value),
    );
    if (gamma === midtoneGamma) return;
    adjust(
      {
        midtoneGamma: gamma === 1 ? undefined : gamma,
      },
      documentKey,
      'Midtone gamma',
    );
  };
  const activeColorPicker =
    colorPicker?.documentKey === documentKey && positive
      ? colorPicker.mode
      : null;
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
  const [cropDraft, setCropDraft] = useState<
    (CropSettings & { key: string; previewAnchor?: CropPreviewAnchor }) | null
  >(null);
  const editingCrop =
    cropDraft?.key === documentKey && !loading ? cropDraft : null;
  const vignette = adjustments.vignette ?? defaultVignette;
  const vignetteScope = useMemo(
    () => ({ documentKey, loading, bounds: vignette.bounds }),
    [documentKey, loading, vignette.bounds],
  );
  const [vignetteDraft, setVignetteDraft] = useState<{
    scope: typeof vignetteScope;
    bounds: FrameCrop;
  }>();
  const editingVignette =
    vignetteDraft?.scope === vignetteScope ? vignetteDraft : undefined;
  const [showVignetteGuides, setShowVignetteGuides] = useState(false);
  useEffect(() => {
    if (!editingVignette) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented)
        setVignetteDraft(undefined);
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [editingVignette]);
  const changeVignette = (field: VignetteControl, value: number) => {
    if (field === 'startRadius')
      value = Math.max(
        0,
        Math.min(value, Math.floor(vignette.fullStrengthRadius - 1)),
      );
    if (field === 'fullStrengthRadius')
      value = Math.min(
        vignetteRange.radius.max,
        Math.max(value, Math.ceil(vignette.startRadius + 1)),
      );
    if (vignette[field] === value) return;
    adjust({ vignette: { ...vignette, [field]: value } });
  };
  const areaScope = useMemo(
    () => ({
      documentKey,
      negativeConversion,
      loading,
      source: photo?.sourceFile,
      filmBasePoint: adjustments.filmBasePoint,
      referenceExponent: adjustments.referenceExponent,
      analysisArea: adjustments.analysisArea,
      neutralPoints: adjustments.neutralPoints,
    }),
    [
      documentKey,
      negativeConversion,
      loading,
      photo?.sourceFile,
      adjustments.filmBasePoint,
      adjustments.referenceExponent,
      adjustments.analysisArea,
      adjustments.neutralPoints,
    ],
  );
  const [areaDraft, setAreaDraft] = useState<{
    scope: typeof areaScope;
    original: FrameCrop;
    area?: FrameCrop;
    edited?: boolean;
  }>();
  const editingArea =
    !loading && areaDraft?.scope === areaScope ? areaDraft : undefined;
  const cancelArea = useCallback(() => setAreaDraft(undefined), [setAreaDraft]);
  useEffect(() => {
    if (!editingArea) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancelArea();
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [editingArea, cancelArea]);
  const analysisDimensions =
    previewPositive?.sourceDimensions ?? sourceDimensions;
  const defaultArea = defaultAnalysisArea(
    analysisDimensions.width,
    analysisDimensions.height,
  );
  const draftArea = editingArea?.area ?? defaultArea;
  const previousArea = editingArea?.original ?? defaultArea;
  const showPreviousArea =
    !!editingArea?.edited &&
    (Math.abs(draftArea.angle - previousArea.angle) > 1e-8 ||
      (['x', 'y', 'width', 'height'] as const).some(
        (field) =>
          Math.abs(draftArea.rect[field] - previousArea.rect[field]) > 1e-8,
      ));
  const rotateAnalysisArea = (angle: number) => {
    if (!editingArea) return;
    setAreaDraft({
      ...editingArea,
      edited: true,
      area: {
        ...draftArea,
        angle: angle * (orientation.mirrored ? -1 : 1),
      },
    });
  };
  const saveAnalysisArea = () => {
    if (!editingArea) return;
    adjust(
      { analysisArea: editingArea.area },
      documentKey,
      'Change analysis area',
    );
    cancelArea();
  };
  const setFilmBasePoint = (point?: NeutralPoint) => {
    commitEdit();
    adjust(
      { filmBasePoint: point, filmBase: undefined },
      documentKey,
      point ? 'Sample film base' : 'Clear film base',
    );
  };
  const displayCrop = (rect: CropRect) =>
    mapCrop(rect, (point) => orientPoint(point, orientation));
  const sourceCrop = (rect: CropRect) =>
    mapCrop(rect, (point) => unorientPoint(point, orientation));
  const vignetteBounds = editingVignette?.bounds ?? vignette.bounds;
  const displayedVignette = {
    ...vignette,
    bounds: {
      rect: displayCrop(vignetteBounds.rect),
      angle: vignetteBounds.angle * (orientation.mirrored ? -1 : 1),
    },
  };
  const cropGeometry = useMemo(
    () => orientedCropGeometry(sourceDimensions, orientation, crop),
    [sourceDimensions, orientation, crop],
  );
  const cropped =
    !editingCrop &&
    !editingArea &&
    !editingVignette &&
    (crop.rect !== fullCrop || crop.angle !== 0);
  const output = useMemo(
    () => ({
      width: cropped ? cropGeometry.width : width,
      height: cropped ? cropGeometry.height : height,
    }),
    [cropped, cropGeometry, width, height],
  );
  const {
    centerX: cropCenterX,
    centerY: cropCenterY,
    angle: cropAngle,
  } = cropGeometry;
  const draftAngle =
    (editingCrop?.angle ?? 0) * (orientation.mirrored ? -1 : 1);
  const draftPreview = editingCrop
    ? previewCrop(
        displayCrop(editingCrop.rect),
        -draftAngle,
        dimensions,
        editingCrop.previewAnchor,
      )
    : undefined;
  const rotateCropDraft = (angle: number) => {
    setCropDraft({
      ...(editingCrop ?? savedCrop),
      key: documentKey,
      angle: angle * (orientation.mirrored ? -1 : 1),
      previewAnchor: draftPreview && {
        source: draftPreview.sourceCenter,
        view: draftPreview.viewCenter,
      },
    });
  };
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
    setCrop(settings);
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
  const moduleSwitchDisabled =
    disabled || !!editingCrop || !!editingArea || !!editingVignette;
  const moduleSwitch = (id: PhotoModule, title: string) => ({
    checked: !disabledModules?.includes(id),
    editableWhenOff: true,
    disabled: moduleSwitchDisabled,
    onCheckedChange: (enabled: boolean) => {
      cancelFilmBasePicker();
      cancelNeutralPicker();
      setColorPicker(null);
      setModuleEnabled(id, enabled, title);
    },
  });

  const displaySize = output;
  const areaViewKey = `analysis-area:${documentKey}`;
  const boundsViewKey = `frame-bounds:${documentKey}`;
  const selectionViewKey = editingArea
    ? areaViewKey
    : editingVignette
      ? boundsViewKey
      : undefined;
  const navigationKeys = useMemo(
    () =>
      selectionViewKey && viewKeys ? [...viewKeys, selectionViewKey] : viewKeys,
    [viewKeys, selectionViewKey],
  );
  const navigation = usePhotoView({
    preservePixelScale: !!rawFile,
    fitMargin,
    panMargin: 0.25,
    host,
    photo: displaySize,
    viewport,
    documentKey: selectionViewKey ?? documentKey,
    disabled,
    liveKeys: navigationKeys,
    orientation,
  });
  const { scale, x, y } = navigation.state.view;
  const fit = navigation.state.setting === 'fit';
  const pixelRatio = navigation.pixelRatio;
  const previewSize = previewPositive?.image ?? photo?.image;
  const needsMorePixels =
    !fit &&
    !!previewSize &&
    scale * pixelRatio >
      Math.min(
        previewSize.width / sourceDimensions.width,
        previewSize.height / sourceDimensions.height,
      );
  useEffect(() => {
    if (editingArea) return;
    const next = needsMorePixels && !loading ? rawFile : undefined;
    if (next === detailFile) return;
    const frame = requestAnimationFrame(() => setDetailFile(next));
    return () => cancelAnimationFrame(frame);
  }, [
    editingArea,
    needsMorePixels,
    loading,
    rawFile,
    detailFile,
    setDetailFile,
  ]);
  useEffect(() => {
    if (
      !positive &&
      needsMorePixels &&
      photo?.embeddedPreview &&
      ready &&
      !loading &&
      !detailLoading
    ) {
      onRequestPhotoDetail?.(photo);
    }
  }, [
    positive,
    needsMorePixels,
    photo,
    ready,
    loading,
    detailLoading,
    onRequestPhotoDetail,
  ]);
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
  // Keep the decoded scan visible until the developed preview is ready.
  const displayImage = positive?.image ?? image;
  // Keep the matte inside the image edge so the two rasterized bounds
  // cannot reveal a bright fringe when the image falls between device pixels.
  const matteInset = 1 / (scale * pixelRatio);
  const showMatte =
    photo?.mayHaveTransparency && matteInset * 2 < Math.min(width, height);
  const displayCropTransform = cropped;
  const imageTransform = displayCropTransform
    ? {
        x: output.width / 2,
        y: output.height / 2,
        rotation: -cropAngle,
        offsetX: cropCenterX,
        offsetY: cropCenterY,
      }
    : draftPreview
      ? {
          x: draftPreview.anchor.view.x * width,
          y: draftPreview.anchor.view.y * height,
          rotation: -draftAngle,
          offsetX: draftPreview.anchor.source.x * width,
          offsetY: draftPreview.anchor.source.y * height,
        }
      : undefined;
  const compareImage =
    compareRequested &&
    comparisonRaw &&
    !pickingFilmBase &&
    !neutralPicker &&
    !activeColorPicker &&
    !editingCrop &&
    !editingArea &&
    !editingVignette
      ? embeddedJpeg
      : undefined;
  const renderSource = (
    source: CanvasImageSource | undefined,
    embedded = false,
  ) => {
    const { width: sourceWidth, height: sourceHeight } = sourceDimensions;
    let crop:
      { x: number; y: number; width: number; height: number } | undefined;
    if (
      embedded &&
      (source instanceof ImageBitmap || source instanceof HTMLImageElement)
    ) {
      const imageWidth =
        source instanceof HTMLImageElement ? source.naturalWidth : source.width;
      const imageHeight =
        source instanceof HTMLImageElement
          ? source.naturalHeight
          : source.height;
      const aspect = sourceWidth / sourceHeight;
      const cropWidth = Math.min(imageWidth, imageHeight * aspect);
      const cropHeight = Math.min(imageHeight, imageWidth / aspect);
      crop = {
        x: (imageWidth - cropWidth) / 2,
        y: (imageHeight - cropHeight) / 2,
        width: cropWidth,
        height: cropHeight,
      };
    }
    return (
      <Group
        x={width / 2}
        y={height / 2}
        scaleX={orientation.mirrored ? -1 : 1}
      >
        <Group rotation={orientation.quarterTurns * 90}>
          <CanvasImage
            image={source}
            x={-sourceWidth / 2}
            y={-sourceHeight / 2}
            width={sourceWidth}
            height={sourceHeight}
            crop={crop}
          />
        </Group>
      </Group>
    );
  };
  const displayScale = scale;
  const displayX = x;
  const displayY = y;
  const comparisonWidth = displaySize.width * displayScale;
  const comparisonX = displayX + (comparisonWidth * comparisonSplit) / 100;
  const comparisonTop = Math.max(0, displayY);
  const comparisonBottom = Math.min(
    viewport.height,
    displayY + displaySize.height * displayScale,
  );
  const comparisonLabelTop = comparisonTop + 16;
  const comparisonLabels = (
    [
      [embeddedSideLabel, displayX, comparisonX],
      ['RAW', comparisonX, displayX + comparisonWidth],
    ] as const
  ).map(([label, start, end]) => {
    const left = Math.max(0, start);
    return { label, left, width: Math.min(viewport.width, end) - left };
  });
  const updateComparisonSplit = (value: number) =>
    setComparisonSplit(Math.max(0, Math.min(100, Math.round(value))));
  const [croppedOverview, setCroppedOverview] = useState('');
  const overviewSource = positive?.image;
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

  const rollThumbnails = useRollThumbnails({
    frames: exportPhotos,
    activeId: activePhotoId,
    alphaMatte,
    frameAdjustments: renderAdjustmentsByFrame,
    crops,
    activeSource: previewPositive?.image,
    activeReady:
      previewPositive?.adjustments === renderAdjustments &&
      !previewPositive.draft,
    activeFailed: !!conversion && 'error' in conversion,
  });

  const exportFile = exportPhotos.find(({ id }) => id === activePhotoId)?.file;
  const historyDisabled =
    !photo ||
    loading ||
    exporting ||
    !!editingCrop ||
    !!editingArea ||
    !!editingVignette;
  const historyCommand = useRef({ historyDisabled, restoreHistory });
  useLayoutEffect(() => {
    historyCommand.current = { historyDisabled, restoreHistory };
  }, [historyDisabled, restoreHistory]);
  useEffect(() => {
    const run = (direction: 'undo' | 'redo') => {
      const command = historyCommand.current;
      if (!command.historyDisabled) command.restoreHistory(direction);
    };
    const allowsTextUndo = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement &&
          ![
            'number',
            'range',
            'color',
            'checkbox',
            'radio',
            'button',
            'file',
          ].includes(target.type)));
    const keydown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        !(event.metaKey || event.ctrlKey)
      )
        return;
      const key = event.key.toLowerCase();
      const direction =
        key === 'z'
          ? event.shiftKey
            ? 'redo'
            : 'undo'
          : key === 'y' && event.ctrlKey && !event.metaKey && !event.shiftKey
            ? 'redo'
            : null;
      if (
        !direction ||
        allowsTextUndo(event.target) ||
        (event.target instanceof Element && event.target.closest('dialog'))
      )
        return;
      event.preventDefault();
      run(direction);
    };
    window.addEventListener('keydown', keydown, true);
    const unsubscribe = platform().onHistoryCommand?.((direction) => {
      const target = document.activeElement;
      if (target?.closest('dialog')) return;
      if (allowsTextUndo(target)) document.execCommand(direction);
      else run(direction);
    });
    return () => {
      window.removeEventListener('keydown', keydown, true);
      unsubscribe?.();
    };
  }, []);
  const { canUndo, canRedo, undoLabel, redoLabel } = historyStatus;
  useEffect(() => {
    platform().updateHistoryMenu?.({
      canUndo: canUndo && !historyDisabled,
      canRedo: canRedo && !historyDisabled,
      undoLabel,
      redoLabel,
    });
  }, [canUndo, canRedo, undoLabel, redoLabel, historyDisabled]);
  const exportStatus = exporting
    ? 'Exporting…'
    : loading
      ? 'Opening photo…'
      : `Export ${exportFormat.toUpperCase()}`;

  return (
    <EditorWorkspace>
      {copySource && (
        <CopySettingsDialog
          sourceName={copySource.name}
          settings={copySource.settings}
          disabledModules={copySource.disabledModules}
          rawSource={copySource.rawSource}
          sampleControlled={copySource.sampleControlled}
          onCancel={() => setCopySource(null)}
          onCopy={(settings) => {
            setCopiedSettings(settings);
            setCopySource(null);
            showPhotoFeedback(`Settings copied from ${copySource.name}.`);
          }}
        />
      )}
      {photo && resetAdjustmentsKey === documentKey && (
        <ConfirmationDialog
          title="Reset color and tone sliders?"
          description="Restore the default values for this photo’s color, tone, and inversion sliders. Input Levels, crop, orientation, and saved edits are kept. You can undo this reset."
          confirmLabel="Reset sliders"
          confirmColor="crimson"
          onCancel={() => setResetAdjustmentsKey(null)}
          onConfirm={() => {
            setResetAdjustmentsKey(null);
            adjust(
              defaultNegativeAdjustments,
              documentKey,
              'Reset adjustment sliders',
            );
          }}
        />
      )}
      {editMenuHost &&
        createPortal(
          <AppMenu
            label="Edit"
            items={[
              {
                label: undoLabel ? `Undo ${undoLabel}` : 'Undo',
                disabled: historyDisabled || !canUndo,
                onSelect: () => restoreHistory('undo'),
              },
              {
                label: redoLabel ? `Redo ${redoLabel}` : 'Redo',
                disabled: historyDisabled || !canRedo,
                onSelect: () => restoreHistory('redo'),
              },
              {
                label: 'Clear all edits…',
                disabled: !canClearEdits,
                separatorBefore: true,
                onSelect: onClearEdits,
              },
            ]}
          />,
          editMenuHost,
        )}
      {historyHost &&
        createPortal(
          <HistoryControls
            status={historyStatus}
            disabled={historyDisabled}
            onUndo={() => restoreHistory('undo')}
            onRedo={() => restoreHistory('redo')}
          />,
          historyHost,
        )}
      {zoomHost &&
        createPortal(
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-80 max-w-full">
              <PhotoZoomSlider
                compact
                label="Toolbar zoom"
                fit={fit}
                fitMargin={fitMargin}
                scale={scale}
                photo={displaySize}
                viewport={viewport}
                disabled={disabled}
                onZoom={navigation.zoom}
              />
            </div>
            <IconButton
              label="Histogram RGB"
              aria-controls={histogramId}
              aria-pressed={histogramVisible && !!photo}
              disabled={!photo}
              className="aria-pressed:bg-tone-hover"
              onClick={() => setHistogramVisible((visible) => !visible)}
            >
              <ChartNoAxesColumn aria-hidden="true" />
            </IconButton>
          </div>,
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
              primaryDisabled={!exportFile || loading || exporting}
              aria-busy={loading || exporting || undefined}
              onClick={() => {
                if (!exportFile) return;
                void exportCurrent({
                  file: exportFile,
                  adjustments: renderAdjustments,
                  orientation,
                  crop,
                  metadata: analogMetadata.enabled ? analogMetadata : undefined,
                });
              }}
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
                      adjustments: renderAdjustmentsByFrame,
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
              navigation.cursor ??
              (neutralPicker
                ? neutralSampleCursors[neutralPicker.first ? 1 : 0]
                : activeColorPicker || pickingFilmBase
                  ? pipetteCursor
                  : undefined),
          }}
          onClick={(event) => {
            if (
              editingCrop ||
              editingArea ||
              editingVignette ||
              (!pickingFilmBase && !activeColorPicker && !neutralPicker)
            )
              return;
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
              (!pickingFilmBase && (u < 0 || v < 0 || u >= 1 || v >= 1))
            ) {
              showPhotoFeedback(
                pickingFilmBase
                  ? 'Click inside the scan on the unexposed film edge.'
                  : 'Click inside the photo to sample a color.',
                'error',
              );
              return;
            }
            if (!pickingFilmBase && !positive) return;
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
              showPhotoFeedback(
                pickingFilmBase
                  ? 'Click inside the scan on the unexposed film edge.'
                  : 'Click inside the photo to sample a color.',
                'error',
              );
              return;
            }
            const source = unorientPoint(point, orientation);
            if (pickingFilmBase) {
              setFilmBasePoint(source);
              return;
            }
            if (!positive) return;
            if (neutralPicker) {
              if (!neutralPicker.first) {
                setNeutralPicker({ first: source });
                return;
              }
              commitEdit();
              adjust(
                {
                  neutralPoints: [neutralPicker.first, source],
                  redRatio: 1,
                  blueRatio: 1,
                },
                documentKey,
                'Sample neutral spots',
              );
              setNeutralPicker({});
              return;
            }
            if (!activeColorPicker) return;
            commitEdit();
            adjust(
              {
                colorSample: { mode: activeColorPicker, point: source },
                temperature: 0,
                tint: 0,
              },
              documentKey,
              'Sample color',
            );
          }}
          className={`relative flex min-h-[40vh] min-w-0 flex-1 flex-col overflow-hidden outline-none md:min-h-0 ${compareImage ? 'select-none' : ''}`}
        >
          {(neutralPicker
            ? neutralPicker.first
              ? [neutralPicker.first]
              : adjustments.neutralPoints
            : [
                pickingFilmBase
                  ? adjustments.filmBasePoint
                  : activeColorPicker
                    ? adjustments.colorSample?.mode === activeColorPicker
                      ? adjustments.colorSample?.point
                      : undefined
                    : undefined,
              ]
          )?.map((point, index) => {
            if (!point) return null;
            const oriented = orientPoint(point, orientation);
            let u = oriented.x;
            let v = oriented.y;
            if (displayCropTransform) {
              const radians = (cropAngle * Math.PI) / 180;
              const dx = u * width - cropCenterX;
              const dy = v * height - cropCenterY;
              u =
                0.5 +
                (dx * Math.cos(radians) + dy * Math.sin(radians)) /
                  output.width;
              v =
                0.5 +
                (-dx * Math.sin(radians) + dy * Math.cos(radians)) /
                  output.height;
            }
            if (!pickingFilmBase && (u < 0 || u >= 1 || v < 0 || v >= 1))
              return null;
            return (
              <span
                key={index}
                aria-hidden="true"
                className="pointer-events-none absolute z-10 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-sample-marker-base ring-1 ring-sample-marker-ring"
                style={{
                  left: displayX + u * displaySize.width * displayScale,
                  top: displayY + v * displaySize.height * displayScale,
                }}
              >
                {neutralPicker && (
                  <span className="absolute -top-2.5 left-2.5 text-xs leading-none font-semibold text-white [text-shadow:0_0_2px_black,0_1px_2px_black]">
                    {index + 1}
                  </span>
                )}
              </span>
            );
          })}
          {photoFeedback && (
            <div
              key={photoFeedback.revision}
              className="photo-settings-feedback"
              data-tone={photoFeedback.tone}
              role={photoFeedback.tone === 'error' ? 'alert' : 'status'}
            >
              <div className="settings-feedback-toast flex items-center gap-3 text-2xl font-medium">
                {photoFeedback.tone === 'error' ? (
                  <CircleAlert className="size-6 shrink-0" aria-hidden="true" />
                ) : (
                  <Check className="size-6 shrink-0" aria-hidden="true" />
                )}
                <span>{photoFeedback.message}</span>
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
                aria-label={
                  compareImage
                    ? `${embeddedLabel} on the left and RAW on the right: ${photo.document.photo.name}`
                    : `Photo preview: ${photo.document.photo.name}`
                }
              >
                <Stage width={size.width} height={size.height}>
                  <Layer ref={layer} listening={false}>
                    <Group
                      x={displayX}
                      y={displayY}
                      scaleX={displayScale}
                      scaleY={displayScale}
                      clipWidth={
                        pickingFilmBase || draftPreview
                          ? undefined
                          : displaySize.width
                      }
                      clipHeight={
                        pickingFilmBase || draftPreview
                          ? undefined
                          : displaySize.height
                      }
                    >
                      {displayCropTransform && (
                        <Rect
                          width={output.width}
                          height={output.height}
                          fill="black"
                        />
                      )}
                      {draftPreview && (
                        <Rect
                          x={draftPreview.rect.x * width}
                          y={draftPreview.rect.y * height}
                          width={draftPreview.rect.width * width}
                          height={draftPreview.rect.height * height}
                          fill="black"
                        />
                      )}
                      <Group {...imageTransform}>
                        {showMatte && (
                          <Rect
                            x={matteInset}
                            y={matteInset}
                            width={width - matteInset * 2}
                            height={height - matteInset * 2}
                            fill={alphaMatte}
                          />
                        )}
                        {renderSource(
                          compareImage ? comparisonRaw?.image : displayImage,
                          !compareImage && !positive && !!photo.embeddedPreview,
                        )}
                      </Group>
                      {compareImage && (
                        <>
                          <Group
                            clipWidth={
                              (displaySize.width * comparisonSplit) / 100
                            }
                            clipHeight={displaySize.height}
                          >
                            {displayCropTransform && (
                              <Rect
                                width={output.width}
                                height={output.height}
                                fill="black"
                              />
                            )}
                            <Group {...imageTransform}>
                              {renderSource(compareImage, true)}
                            </Group>
                          </Group>
                        </>
                      )}
                    </Group>
                  </Layer>
                </Stage>
              </div>
              {compareImage &&
                comparisonLabelTop + 32 <= comparisonBottom &&
                comparisonLabels.map(
                  ({ label, left, width }) =>
                    width >= 88 && (
                      <div
                        key={label}
                        aria-hidden="true"
                        className={`pointer-events-none absolute z-10 flex px-4 ${label === 'RAW' ? 'justify-end' : ''}`}
                        style={{ left, top: comparisonLabelTop, width }}
                      >
                        <span className="settings-feedback-toast text-2xl font-medium">
                          {label}
                        </span>
                      </div>
                    ),
                )}
              {compareImage && comparisonBottom > comparisonTop && (
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label={`${embeddedLabel} comparison split`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={comparisonSplit}
                  aria-valuetext={`${comparisonSplit}% ${embeddedSideLabel}`}
                  data-dragging={draggingComparison}
                  className="group absolute z-10 flex w-6 -translate-x-1/2 touch-none cursor-ew-resize items-center justify-center outline-none"
                  style={{
                    left: Math.max(
                      1,
                      Math.min(viewport.width - 1, comparisonX),
                    ),
                    top: comparisonTop,
                    height: comparisonBottom - comparisonTop,
                    visibility:
                      !draggingComparison &&
                      (comparisonX < 0 || comparisonX > viewport.width)
                        ? 'hidden'
                        : undefined,
                  }}
                  onPointerDown={(event) => {
                    if (event.button !== 0 || !event.isPrimary) return;
                    event.preventDefault();
                    event.stopPropagation();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setDraggingComparison(true);
                  }}
                  onPointerMove={(event) => {
                    if (!event.currentTarget.hasPointerCapture(event.pointerId))
                      return;
                    const bounds = host.current?.getBoundingClientRect();
                    if (bounds && comparisonWidth > 0) {
                      updateComparisonSplit(
                        ((event.clientX - bounds.left - displayX) /
                          comparisonWidth) *
                          100,
                      );
                    }
                  }}
                  onLostPointerCapture={() => setDraggingComparison(false)}
                  onKeyDown={(event) => {
                    const values: Record<string, number> = {
                      ArrowLeft: comparisonSplit - 1,
                      ArrowDown: comparisonSplit - 1,
                      ArrowRight: comparisonSplit + 1,
                      ArrowUp: comparisonSplit + 1,
                      Home: 0,
                      End: 100,
                    };
                    const value = values[event.key];
                    if (typeof value !== 'number') return;
                    event.preventDefault();
                    event.stopPropagation();
                    updateComparisonSplit(value);
                  }}
                >
                  <div className="pointer-events-none absolute inset-y-0 w-px bg-content-primary opacity-0 shadow-sm group-hover:opacity-100 group-focus-visible:opacity-100 group-data-[dragging=true]:opacity-100" />
                  <div className="pointer-events-none relative size-4 rounded-full border border-content-primary bg-panel-base opacity-0 shadow-sm group-hover:opacity-100 group-focus-visible:opacity-100 group-data-[dragging=true]:opacity-100" />
                </div>
              )}
              {compareImage && (
                <AppNotificationStack>
                  <AppNotification
                    action={{
                      label: 'Close comparison',
                      onClick: () => setComparisonFile(undefined),
                    }}
                  >
                    RAW Decoder vs. {embeddedLabel} (Preview Only)
                  </AppNotification>
                </AppNotificationStack>
              )}
              {editingArea && (
                <CropOverlay
                  key={areaViewKey}
                  label="Analysis area selection"
                  overscan={0}
                  rect={displayCrop(draftArea.rect)}
                  referenceArea={
                    showPreviousArea
                      ? {
                          rect: displayCrop(previousArea.rect),
                          angle:
                            previousArea.angle *
                            (orientation.mirrored ? -1 : 1),
                        }
                      : undefined
                  }
                  angle={draftArea.angle * (orientation.mirrored ? -1 : 1)}
                  onRotate={rotateAnalysisArea}
                  width={width * scale}
                  height={height * scale}
                  x={x}
                  y={y}
                  onChange={(rect) => {
                    setAreaDraft({
                      ...editingArea,
                      edited: true,
                      area: {
                        ...draftArea,
                        rect: sourceCrop(rect),
                      },
                    });
                  }}
                />
              )}
              {editingVignette && (
                <CropOverlay
                  key={boundsViewKey}
                  label="Exposed frame bounds"
                  rect={displayedVignette.bounds.rect}
                  angle={displayedVignette.bounds.angle}
                  maskBounds={{ x: -x, y: -y, ...size }}
                  width={width * scale}
                  height={height * scale}
                  x={x}
                  y={y}
                  onRotate={(angle) =>
                    setVignetteDraft({
                      ...editingVignette,
                      bounds: {
                        ...editingVignette.bounds,
                        angle: angle * (orientation.mirrored ? -1 : 1),
                      },
                    })
                  }
                  onChange={(rect) =>
                    setVignetteDraft({
                      ...editingVignette,
                      bounds: {
                        ...editingVignette.bounds,
                        rect: sourceCrop(rect),
                      },
                    })
                  }
                />
              )}
              {!loading &&
                !editingArea &&
                !editingCrop &&
                !pickingFilmBase &&
                !activeColorPicker &&
                !neutralPicker &&
                (editingVignette ||
                  (showVignetteGuides && renderAdjustments.vignette)) && (
                  <VignetteGuides
                    key={documentKey}
                    correction={displayedVignette}
                    scan={dimensions}
                    image={displaySize}
                    viewport={size}
                    view={{ x, y, scale }}
                    crop={imageTransform}
                    editing={!!editingVignette}
                    interaction={
                      editingVignette || disabled
                        ? undefined
                        : {
                            begin: (field) =>
                              beginEdit(
                                vignetteControls.find(
                                  ([control]) => control === field,
                                )![1],
                              ),
                            change: changeVignette,
                            finish: (cancel) =>
                              cancel ? cancelEdit() : commitEdit(),
                          }
                    }
                  />
                )}
              {editingCrop && draftPreview && (
                <CropOverlay
                  key={documentKey}
                  fixedFrame
                  showThirds
                  maskBounds={{
                    x: -x,
                    y: -y,
                    width: size.width,
                    height: size.height,
                  }}
                  rect={draftPreview.rect}
                  ratio={ratioFor(editingCrop)}
                  angle={draftAngle}
                  onRotate={rotateCropDraft}
                  width={width * scale}
                  height={height * scale}
                  x={x}
                  y={y}
                  onChange={(rect) =>
                    setCropDraft({
                      ...editingCrop,
                      previewAnchor: draftPreview.anchor,
                      rect: sourceCrop(
                        cropFromPreview(
                          rect,
                          -draftAngle,
                          dimensions,
                          draftPreview.anchor,
                        ),
                      ),
                    })
                  }
                />
              )}
            </>
          ) : (
            <EmptyPhotoCanvas
              {...{ loadingLabel, onCancelLoading, draggingPhoto }}
            />
          )}
        </div>
        <div
          id={histogramId}
          hidden={!histogramVisible || !photo}
          className="pointer-events-none absolute top-3 left-3 z-10 w-64 max-w-[calc(100%-1.5rem)]"
        >
          <PhotoHistogram
            scan={scanHistogram}
            positive={previewPositive?.positiveHistogram}
            hasPhoto={!!photo}
            inverted={true}
            scanEdits={!!renderAdjustments.bypassInversion}
            error={
              conversion && 'error' in conversion ? conversion.error : undefined
            }
          />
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
        selectedPresetId={presetId ?? defaultColorPreset.id}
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
          (!!adjustments.neutralPoints ||
            Object.keys(preset.settings).some((key) => {
              const field = key as keyof ColorSettings;
              return (
                preset.settings[field] !==
                snapshotColorSettings(adjustments)[field]
              );
            }))
        }
        disabled={!activePhotoId || loading || exporting}
        onApply={(preset) => {
          adjust(preset.settings, documentKey, 'Apply preset', preset.id);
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
          <PhotoNavigator
            panMargin={0.25}
            fitMargin={fitMargin}
            photo={displaySize}
            viewport={viewport}
            view={navigation.state.view}
            preview={
              displayCropTransform
                ? croppedOverview
                : (positive?.overviewUrl ?? thumbnail ?? '')
            }
            orientation={displayCropTransform ? undefined : orientation}
            mode={fit ? 'fit' : 'manual'}
            status={
              loading
                ? 'busy'
                : !photo
                  ? 'empty'
                  : disabled || !thumbnail || !positive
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
          {photo && (
            <SidebarSection
              id="orientation"
              title="Orientation"
              moduleSwitch={moduleSwitch('orientation', 'Orientation')}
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
                          aria-pressed={
                            action === 'horizontal' || action === 'vertical'
                              ? flips[action]
                              : undefined
                          }
                          icon={<Icon aria-hidden="true" />}
                          disabled={
                            !!editingCrop ||
                            !!editingArea ||
                            !!editingVignette ||
                            !activePhotoId ||
                            loading
                          }
                          onClick={() => orientPhoto(action)}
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
                    !!editingArea ||
                    !!editingVignette ||
                    !activePhotoId ||
                    loading ||
                    (!savedOrientation.quarterTurns &&
                      !flips.horizontal &&
                      !flips.vertical)
                  }
                  onClick={() => orientPhoto('reset')}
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
              moduleSwitch={moduleSwitch('crop', 'Crop')}
              iconTone="sizing"
              icon={<Crop />}
              defaultOpen={false}
            >
              <Select
                aria-label="Crop aspect ratio"
                options={cropRatios}
                value={(editingCrop ?? savedCrop).proportion}
                disabled={disabled || !!editingArea || !!editingVignette}
                onValueChange={(proportion) =>
                  changeCropRatio({
                    ...(editingCrop ?? savedCrop),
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
                    (editingCrop ?? savedCrop).angle *
                    (orientation.mirrored ? -1 : 1)
                  }
                  disabled={disabled || !!editingArea || !!editingVignette}
                  onValueChange={rotateCropDraft}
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
                    disabled={
                      disabled ||
                      !!editingArea ||
                      !!editingVignette ||
                      pickingFilmBase
                    }
                    onClick={() => {
                      cancelNeutralPicker();
                      setColorPicker(null);
                      setCropDraft({ ...savedCrop, key: documentKey });
                    }}
                  >
                    Edit crop
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  icon={<RotateCcw aria-hidden="true" />}
                  disabled={disabled || !!editingArea || !!editingVignette}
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
          {rawFile && (
            <SidebarSection
              id="raw-decoder"
              title="RAW Decoder"
              defaultOpen={false}
            >
              <div className="space-y-2">
                {embeddedPreviewType && (
                  <>
                    <Switch
                      label={`Compare with ${embeddedLabel}`}
                      checked={compareRequested}
                      disabled={moduleSwitchDisabled || !positive}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          cancelFilmBasePicker();
                          cancelNeutralPicker();
                          setColorPicker(null);
                          setComparisonSplit(50);
                          setDraggingComparison(false);
                        }
                        setComparisonFile(checked ? rawFile : undefined);
                      }}
                    />
                    {compareRequested &&
                      comparisonResult &&
                      'error' in comparisonResult && (
                        <p
                          role="status"
                          className="text-xs text-content-secondary"
                        >
                          Could not render the RAW comparison.
                        </p>
                      )}
                    <Switch
                      label={
                        embeddedIsJpeg
                          ? 'Match Embedded JPEG'
                          : 'Match Embedded Preview'
                      }
                      checked={rawDecoder.matchEmbeddedJpeg}
                      disabled={disabled}
                      onCheckedChange={(matchEmbeddedJpeg) =>
                        adjust(
                          { rawDecoder: { ...rawDecoder, matchEmbeddedJpeg } },
                          documentKey,
                          'Match embedded JPEG',
                        )
                      }
                    />
                    {rawDecoder.matchEmbeddedJpeg && decoderPreview && (
                      <p className="text-xs text-content-secondary">
                        {decoderPreview.rawMatch
                          ? `Auto brightness: ${decoderPreview.rawMatch.exposure.toFixed(2)} EV`
                          : 'No reliable match for the embedded preview'}
                        {decoderPreview.rawMatch &&
                          !decoderPreview.rawMatch.contrast && (
                            <span className="block">
                              No reliable contrast match
                            </span>
                          )}
                        {decoderPreview.rawMatch &&
                          !decoderPreview.rawMatch.color && (
                            <span className="block">
                              No reliable color match
                            </span>
                          )}
                      </p>
                    )}
                  </>
                )}
                <p className="text-xs">Baseline Exposure</p>
                <RangeField
                  {...rawBaselineRange}
                  label="Baseline Exposure"
                  unit="EV"
                  value={rawDecoder.baselineExposure}
                  resetValue={0}
                  disabled={disabled}
                  interaction={editInteraction('RAW baseline exposure')}
                  onValueChange={(baselineExposure) =>
                    adjust(
                      { rawDecoder: { ...rawDecoder, baselineExposure } },
                      documentKey,
                      'RAW baseline exposure',
                    )
                  }
                />
              </div>
            </SidebarSection>
          )}
          <SidebarSection
            id="process"
            title="Negative Conversion"
            moduleSwitch={moduleSwitch('inversion', 'Negative Conversion')}
            icon={<Lightbulb />}
            iconTone="primary"
          >
            <div className="space-y-2">
              <Field label="Conversion Type">
                {(id) => (
                  <Select
                    id={id}
                    options={processOptions}
                    value={process}
                    onValueChange={(next) => {
                      if (next === 'color-negative') setProcess(next);
                    }}
                  />
                )}
              </Field>
              {photo &&
                (editingArea ? (
                  <div className="space-y-2">
                    <p
                      aria-hidden={!showPreviousArea}
                      className={
                        showPreviousArea
                          ? 'text-xs text-content-secondary'
                          : 'invisible text-xs'
                      }
                    >
                      Dashed outline shows the area currently used by Auto.
                    </p>
                    <NumberField
                      label="Analysis area angle"
                      unit="°"
                      min={-45}
                      max={45}
                      step={0.1}
                      value={
                        (editingArea.area ?? defaultArea).angle *
                        (orientation.mirrored ? -1 : 1)
                      }
                      onValueChange={rotateAnalysisArea}
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        disabled={disabled}
                        onClick={saveAnalysisArea}
                      >
                        Apply
                      </Button>
                      <Button size="sm" variant="outline" onClick={cancelArea}>
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!editingArea.area}
                        onClick={() =>
                          setAreaDraft({
                            ...editingArea,
                            area: undefined,
                            edited: true,
                          })
                        }
                      >
                        Reset to default
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<Crop aria-hidden="true" />}
                    disabled={
                      disabled ||
                      !!editingCrop ||
                      !!editingArea ||
                      !!editingVignette ||
                      !positive
                    }
                    onClick={() => {
                      cancelFilmBasePicker();
                      cancelNeutralPicker();
                      setColorPicker(null);
                      const area = adjustments.analysisArea;
                      setAreaDraft({
                        scope: areaScope,
                        original: area ?? defaultArea,
                        area,
                      });
                    }}
                  >
                    Analysis area
                  </Button>
                ))}
              {photo && (
                <div className="space-y-2 pb-1">
                  <Field label="Pick film base">
                    {(id) => (
                      <InlineInputGroup className="control-segments w-full justify-between">
                        <IconButton
                          id={id}
                          label="Pick film base"
                          tooltip="Sample a clean, unexposed area of the film edge."
                          className="control-segment"
                          aria-pressed={pickingFilmBase}
                          disabled={
                            disabled ||
                            !!editingCrop ||
                            !!editingArea ||
                            !!editingVignette ||
                            !positive
                          }
                          onClick={() => {
                            if (pickingFilmBase) {
                              cancelFilmBasePicker();
                              return;
                            }
                            setColorPicker(null);

                            cancelNeutralPicker();
                            setFilmBasePicker(documentKey);
                          }}
                        >
                          {!pickingFilmBase && <Pipette aria-hidden="true" />}
                        </IconButton>
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label="Clear film base sample"
                          className="gap-1 px-2 text-xs"
                          disabled={
                            disabled ||
                            !!editingArea ||
                            !!editingVignette ||
                            !(adjustments.filmBasePoint || adjustments.filmBase)
                          }
                          onClick={() => {
                            setFilmBasePoint();
                          }}
                        >
                          Clear sample
                        </Button>
                      </InlineInputGroup>
                    )}
                  </Field>
                </div>
              )}
              {photo && (
                <div>
                  <p className="text-xs">Reference Exponent</p>
                  <RangeField
                    label="Reference Exponent"
                    interaction={editInteraction('Reference exponent')}
                    resetValue={defaultNegativeAdjustments.referenceExponent}
                    valueText={adjustments.referenceExponent.toFixed(2)}
                    value={adjustments.referenceExponent}
                    min={0.5}
                    sliderMax={5}
                    max={12}
                    step={0.05}
                    inputStep={0.01}
                    onValueChange={(referenceExponent) =>
                      adjust({ referenceExponent })
                    }
                  />
                </div>
              )}
              {photo && (
                <>
                  <Field label="Pick neutral spots">
                    {(id) => (
                      <InlineInputGroup className="control-segments w-full justify-between">
                        <IconButton
                          id={id}
                          label="Pick neutral spots"
                          tooltip="Sample two neutral gray areas of different brightness."
                          className="control-segment"
                          disabled={
                            disabled ||
                            !positive ||
                            !!editingCrop ||
                            !!editingArea ||
                            !!editingVignette
                          }
                          aria-pressed={!!neutralPicker}
                          onClick={() => {
                            cancelFilmBasePicker();
                            setColorPicker(null);
                            if (neutralPicker) cancelNeutralPicker();
                            else setNeutralPicker({});
                          }}
                        >
                          {!neutralPicker && <Pipette aria-hidden="true" />}
                        </IconButton>
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1 px-2 text-xs"
                          aria-label="Clear neutral spots sample"
                          disabled={
                            disabled ||
                            !!editingArea ||
                            !!editingVignette ||
                            !adjustments.neutralPoints
                          }
                          onClick={() => {
                            if (neutralPicker) setNeutralPicker({});
                            adjust(
                              {
                                redRatio: 1,
                                blueRatio: 1,
                                neutralGains: undefined,
                                neutralPoints: undefined,
                              },
                              documentKey,
                              'Clear neutral spots sample',
                            );
                          }}
                        >
                          Clear sample
                        </Button>
                      </InlineInputGroup>
                    )}
                  </Field>
                  {(
                    [
                      ['redRatio', 'Red Ratio'],
                      ['blueRatio', 'Blue Ratio'],
                    ] as const
                  ).map(([field, label]) => {
                    const value =
                      previewPositive?.sampleStatus[field] ??
                      adjustments[field] ??
                      1;
                    return (
                      <div key={field}>
                        <p className="text-xs">{label}</p>
                        <RangeField
                          label={label}
                          interaction={editInteraction(label)}
                          value={value}
                          valueText={value.toFixed(2)}
                          resetValue={1}
                          {...inversionRatio}
                          onValueChange={(ratio) =>
                            adjust({
                              ...(adjustments.neutralPoints
                                ? {
                                    redRatio:
                                      previewPositive?.sampleStatus.redRatio ??
                                      1,
                                    blueRatio:
                                      previewPositive?.sampleStatus.blueRatio ??
                                      1,
                                  }
                                : {}),
                              [field]: ratio,
                            })
                          }
                        />
                      </div>
                    );
                  })}
                </>
              )}
              {previewPositive?.sampleStatus.invalidFilmBase && (
                <p role="status" className="text-xs text-content-secondary">
                  Film base sample is unavailable. Using Auto.
                </p>
              )}
              {previewPositive?.sampleStatus.invalidArea && (
                <p role="status" className="text-xs text-content-secondary">
                  Analysis area is unavailable. Using full-frame analysis.
                </p>
              )}
              {previewPositive?.sampleStatus.invalidNeutral && (
                <p role="status" className="text-xs text-content-secondary">
                  Neutral spots are unavailable. Using automatic calibration.
                </p>
              )}
              {fullResult && 'error' in fullResult && positive && (
                <p role="status" className="text-xs text-content-secondary">
                  Full RAW detail is unavailable.
                </p>
              )}
              {photo && !positive && (
                <p role="status" className="text-xs text-content-secondary">
                  {conversion && 'error' in conversion
                    ? conversion.error
                    : negativeConversion
                      ? 'Converting negative…'
                      : 'Preparing preview…'}
                </p>
              )}
              {photo && (
                <Button
                  size="sm"
                  variant="outline"
                  icon={<RotateCcw aria-hidden="true" />}
                  aria-label="Reset inversion adjustments"
                  disabled={
                    adjustments.referenceExponent ===
                      defaultNegativeAdjustments.referenceExponent &&
                    (adjustments.redRatio ?? 1) === 1 &&
                    (adjustments.blueRatio ?? 1) === 1 &&
                    !adjustments.neutralPoints
                  }
                  onClick={() =>
                    adjust({
                      referenceExponent:
                        defaultNegativeAdjustments.referenceExponent,
                      redRatio: 1,
                      blueRatio: 1,
                      neutralGains: undefined,
                      neutralPoints: undefined,
                    })
                  }
                >
                  Reset
                </Button>
              )}
            </div>
          </SidebarSection>
          {photo && automaticLevels && tonalRange && (
            <SidebarSection
              id="tonal-range"
              title="Input Levels"
              moduleSwitch={moduleSwitch('input-levels', 'Input Levels')}
              iconTone="typography"
              icon={<Contrast />}
            >
              <div className="space-y-3">
                <div>
                  <TonalInputHistogram
                    bins={previewPositive?.tonalInputHistogram}
                  />
                  <RangeSlider
                    label="Input Levels"
                    max={inputLevelMax}
                    step={0.1}
                    disabled={
                      disabled ||
                      !!editingArea ||
                      !!editingVignette ||
                      !!editingCrop
                    }
                    lower={{
                      label: 'Black point',
                      value: encodeInputLevel(tonalRange.black),
                      valueText: encodeInputLevel(tonalRange.black).toFixed(1),
                      onValueChange: (value) => setTonalPoint('black', value),
                      interaction: editInteraction('Black point'),
                    }}
                    middle={{
                      label: 'Midtone gamma',
                      value: encodeInputLevel(
                        tonalRange.black +
                          (tonalRange.white - tonalRange.black) *
                            0.5 ** midtoneGamma,
                      ),
                      valueText: midtoneGamma.toFixed(2),
                      onValueChange: (level) => {
                        const fraction =
                          (decodeInputLevel(level) - tonalRange.black) /
                          (tonalRange.white - tonalRange.black);
                        if (fraction <= 0)
                          setMidtoneGamma(midtoneGammaRange.max);
                        else if (fraction >= 1)
                          setMidtoneGamma(midtoneGammaRange.min);
                        else
                          setMidtoneGamma(Math.log2(fraction) / Math.log2(0.5));
                      },
                      interaction: editInteraction('Midtone gamma'),
                    }}
                    upper={{
                      label: 'White point',
                      value: encodeInputLevel(tonalRange.white),
                      valueText: encodeInputLevel(tonalRange.white).toFixed(1),
                      onValueChange: (value) => setTonalPoint('white', value),
                      interaction: editInteraction('White point'),
                    }}
                  />
                </div>
                {(
                  [
                    ['black', 'Black point', 'blackPoint'],
                    ['white', 'White point', 'whitePoint'],
                  ] as const
                ).map(([endpoint, label, field]) => {
                  const value = encodeInputLevel(tonalRange[endpoint]);
                  const blocked =
                    disabled ||
                    !!editingArea ||
                    !!editingVignette ||
                    !!editingCrop;
                  const manual = adjustments[field] !== undefined;
                  return (
                    <div key={field} className="flex items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <NumberField
                          label={label}
                          tooltip="Level on a fixed logarithmic input scale."
                          value={value}
                          min={0}
                          max={inputLevelMax}
                          step={0.1}
                          disabled={blocked}
                          onValueChange={(next) =>
                            setTonalPoint(endpoint, next)
                          }
                        />
                      </div>
                      <Tooltip
                        content="Auto calculates this point from the Analysis area."
                        disabledTrigger={blocked || !manual}
                      >
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`Auto ${label.toLowerCase()}`}
                          disabled={blocked || !manual}
                          onClick={() =>
                            adjust(
                              { [field]: undefined },
                              documentKey,
                              `Reset ${label.toLowerCase()}`,
                            )
                          }
                        >
                          Auto
                        </Button>
                      </Tooltip>
                    </div>
                  );
                })}
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <NumberField
                      label="Midtone gamma"
                      tooltip="1.00 is neutral. Higher values brighten midtones and lower values darken them."
                      value={midtoneGamma}
                      {...midtoneGammaRange}
                      step={0.01}
                      disabled={
                        disabled ||
                        !!editingArea ||
                        !!editingVignette ||
                        !!editingCrop
                      }
                      onValueChange={setMidtoneGamma}
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label="Reset midtone gamma"
                    disabled={
                      disabled ||
                      !!editingArea ||
                      !!editingVignette ||
                      !!editingCrop ||
                      midtoneGamma === 1
                    }
                    onClick={() => setMidtoneGamma(1)}
                  >
                    Reset
                  </Button>
                </div>
              </div>
            </SidebarSection>
          )}
          {photo && (
            <SidebarSection
              id="vignette-correction"
              title="Vignette Correction"
              moduleSwitch={moduleSwitch('vignette', 'Vignette Correction')}
              icon={<Aperture />}
              iconTone="position"
              defaultOpen={false}
            >
              <div className="space-y-2">
                {editingVignette ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={disabled}
                      onClick={() => {
                        if (
                          editingVignette.bounds !== vignette.bounds ||
                          !adjustments.vignette
                        )
                          adjust(
                            {
                              vignette: {
                                ...vignette,
                                bounds: editingVignette.bounds,
                              },
                            },
                            documentKey,
                            'Set frame bounds',
                          );
                        setVignetteDraft(undefined);
                      }}
                    >
                      Apply
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setVignetteDraft(undefined)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<Crop aria-hidden="true" />}
                    disabled={
                      disabled || !!editingArea || !!editingCrop || !positive
                    }
                    onClick={() => {
                      cancelFilmBasePicker();
                      cancelNeutralPicker();
                      setColorPicker(null);
                      setVignetteDraft({
                        scope: vignetteScope,
                        bounds: vignette.bounds,
                      });
                    }}
                  >
                    Set Frame Bounds
                  </Button>
                )}
                {vignetteControls.map(([field, label, unit]) => {
                  const isAmount = field === 'amount';
                  const range = isAmount
                    ? vignetteRange.amount
                    : vignetteRange.radius;
                  return (
                    <div key={field}>
                      <p className="text-xs">{label}</p>
                      <RangeField
                        label={label}
                        valueText={`${vignette[field]} ${unit}`}
                        unit={unit}
                        interaction={editInteraction(label)}
                        resetValue={defaultVignette[field]}
                        disabled={
                          disabled ||
                          !!editingVignette ||
                          !!editingCrop ||
                          !!editingArea
                        }
                        {...range}
                        min={
                          range.min + (field === 'fullStrengthRadius' ? 1 : 0)
                        }
                        max={range.max - (field === 'startRadius' ? 1 : 0)}
                        value={vignette[field]}
                        onValueChange={(value) => changeVignette(field, value)}
                      />
                    </div>
                  );
                })}
                <Switch
                  label="Show Guides"
                  checked={showVignetteGuides}
                  onCheckedChange={(visible) => {
                    if (visible && !adjustments.vignette)
                      adjust({ vignette }, documentKey, 'Show vignette guides');
                    setShowVignetteGuides(visible);
                  }}
                  disabled={
                    disabled ||
                    !!editingVignette ||
                    !!editingCrop ||
                    !!editingArea
                  }
                />
              </div>
            </SidebarSection>
          )}
          {photo &&
            adjustmentSections.map(
              ({ module, title, icon: Icon, controls }) => (
                <SidebarSection
                  key={title}
                  id={title.toLowerCase().replaceAll(' ', '-')}
                  title={title}
                  moduleSwitch={moduleSwitch(module, title)}
                  defaultOpen={title !== 'Color by tone'}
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
                              tooltip={
                                mode === 'skin-tone'
                                  ? 'Sample an evenly lit area of skin.'
                                  : 'Sample a neutral gray area with visible detail.'
                              }
                              className={pickerButtonClassName}
                              aria-pressed={activeColorPicker === mode}
                              disabled={
                                !positive || !!editingArea || !!editingVignette
                              }
                              onClick={() => {
                                cancelFilmBasePicker();
                                cancelNeutralPicker();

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
                    </div>
                  )}
                  {title === 'Color' &&
                    renderAdjustments.colorSample &&
                    previewPositive?.adjustments.colorSample ===
                      renderAdjustments.colorSample &&
                    !previewPositive?.sampleStatus.colorBalance && (
                      <p
                        role="status"
                        className="text-xs text-content-secondary"
                      >
                        Color sample is unavailable. Using neutral balance.
                      </p>
                    )}
                  {controls.map(([field, label]) => {
                    const exposure = field === 'exposure';
                    const balance = previewPositive?.sampleStatus.colorBalance;
                    const value =
                      (field === 'temperature' || field === 'tint'
                        ? balance?.[field]
                        : undefined) ?? adjustments[field];
                    const formatted = `${value > 0 ? '+' : ''}${exposure ? value.toFixed(2) : value}${exposure ? ' EV' : ''}`;
                    return (
                      <div key={field}>
                        <p className="text-xs">{label}</p>
                        <RangeField
                          label={label}
                          interaction={editInteraction(label)}
                          valueText={formatted}
                          unit={exposure ? 'EV' : undefined}
                          resetValue={defaultNegativeAdjustments[field]}
                          value={value}
                          min={exposure ? -4 : -100}
                          max={exposure ? 4 : 100}
                          step={exposure ? 0.05 : 1}
                          onValueChange={(next) =>
                            adjust({
                              ...(field === 'temperature' || field === 'tint'
                                ? balance
                                : undefined),
                              [field]: next,
                            })
                          }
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
                      disabled={
                        !(title === 'Color' && adjustments.colorSample) &&
                        controls.every(
                          ([field]) =>
                            adjustments[field] ===
                            defaultNegativeAdjustments[field],
                        )
                      }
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
              ),
            )}
          {photo && (
            <SidebarSection
              id="metadata"
              title="Metadata"
              icon={<Tags />}
              iconTone="caption"
              defaultOpen={false}
              moduleSwitch={{
                checked: analogMetadata.enabled,
                editableWhenOff: true,
                disabled: moduleSwitchDisabled,
                onCheckedChange: (enabled) => updateAnalogMetadata({ enabled }),
              }}
            >
              <div className="mt-3 space-y-3">
                {analogMetadataFields.map(([key, label]) => (
                  <MetadataSuggestionField
                    key={key}
                    field={key}
                    label={label}
                    value={analogMetadata[key]}
                    disabled={loading || exporting}
                    onEditStart={() => beginEdit(`Edit ${label.toLowerCase()}`)}
                    onEditEnd={commitEdit}
                    onChange={(value) => updateAnalogMetadata({ [key]: value })}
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
                      onFocus={() => beginEdit('Edit date and time')}
                      onBlur={commitEdit}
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
                      onFocus={() => beginEdit('Edit author')}
                      onBlur={commitEdit}
                      onChange={(event) =>
                        updateAnalogMetadata({
                          author: event.currentTarget.value,
                        })
                      }
                    />
                  )}
                </Field>
              </div>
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
                    options={[{ value: 'zip', label: 'ZIP (Deflate)' }]}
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
          </SidebarSection>
          {photo && (
            <div className="mx-3 mb-3 grid gap-2">
              <Button
                className="w-full"
                size="sm"
                color="crimson"
                disabled={
                  !canClearEdits ||
                  !Object.entries(defaultNegativeAdjustments).some(
                    ([field, value]) =>
                      adjustments[field as keyof NegativeAdjustments] !== value,
                  )
                }
                onClick={() => setResetAdjustmentsKey(documentKey)}
              >
                Reset color and tone sliders…
              </Button>
              <Button
                className="w-full"
                size="sm"
                color="crimson"
                disabled={!canClearEdits}
                onClick={onClearEdits}
              >
                Clear all edits…
              </Button>
            </div>
          )}
        </div>
        {photo && activePhotoId && (
          <ToolSidebarFooter aria-label="Photo settings actions">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                {settingsActions(
                  'sidebar',
                  activePhotoId,
                  photo.document.photo.name,
                )}
              </div>
              {editActions}
            </div>
          </ToolSidebarFooter>
        )}
      </ToolSidebar>
    </EditorWorkspace>
  );
}
