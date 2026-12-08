import { AppMenu } from '@/components/layout/app-menu';
import { EditorWorkspace } from '@/components/layout/editor-workspace';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import type { FilmRollPhoto } from '@/components/ui/film-roll';
import { IconButton } from '@/components/ui/icon-button';
import { RangeField } from '@/components/ui/range-field';
import { SplitButton } from '@/components/ui/split-button';
import type Konva from 'konva';
import {
  ChartNoAxesColumn,
  Download,
  LoaderCircle,
  Pipette,
  RotateCcw,
} from 'lucide-react';
import type { MouseEvent } from 'react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  adjustmentAnalysis,
  decodeInputLevel,
  defaultNegativeAdjustments,
  effectiveTonalRange,
  linearScanLevels,
  midtoneGammaRange,
  minimumTonalSpan,
  snapshotColorSettings,
  type ColorPickerMode,
  type ColorSettings,
  type NeutralPoint,
} from '../../../../core/src/color-negative';
import {
  defaultColorPreset,
  parseColorPreset,
} from '../../../../core/src/color-presets';
import type {
  AutoEnablePhotoModule,
  PhotoModule,
} from '../../../../core/src/photo-modules';
import {
  changeOrientation,
  orientationFlips,
  orientedSize,
  originalOrientation,
  type OrientationAction,
  type PhotoOrientation,
} from '../../../../core/src/photo-orientation';
import { defaultRawDecoder } from '../../../../core/src/raw-preview-match';
import { ColorPresetStore } from '../presets/color-preset-store';
import { PresetLibraryControls } from '../presets/preset-controls';
import { adjustmentSections } from './adjustment-sections';
import { filmIso } from './analog-export-metadata';
import {
  copySettingsSnapshot,
  type CopiedPhotoSettings,
  type CopySetting,
} from './copy-photo-settings';
import { CopySettingsDialog } from './copy-settings-dialog';
import type { NegativeRollExportOptions } from './export-negative-roll';
import { CropSection, OrientationSection } from './frame-geometry-sections';
import { HistoryControls } from './history-controls';
import { InputLevelsSection } from './input-levels-section';
import { isRawSource, type LoadedPhoto } from './load-photo';
import { NegativeConversionSection } from './negative-conversion-section';
import { PhotoCanvas } from './photo-canvas';
import { photoSamplePoint } from './photo-sample-point';
import { PhotoSettingsActions } from './photo-settings-actions';
import {
  ExportSettingsSection,
  MetadataSection,
  PhotoInfoSection,
  PhotoSidebar,
} from './photo-sidebar';
import { PhotoZoomSlider } from './photo-zoom-slider';
import { RawDecoderSection } from './raw-decoder-section';
import { readRawEmbeddedPreview } from './raw-embedded-preview';
import { renderPhotoOverview } from './render-photo-overview';
import { useColorNegative } from './use-color-negative';
import { type useFrameEdits } from './use-frame-edits';
import { useNegativePreview } from './use-negative-preview';
import { usePhotoExport } from './use-photo-export';
import { usePhotoGeometryTools } from './use-photo-geometry-tools';
import { usePhotoHistoryCommands } from './use-photo-history-commands';
import { usePhotoView } from './use-photo-view';
import { useRollThumbnails, type RollThumbnail } from './use-roll-thumbnails';
import { pickerButtonClassName } from './vignette-controls';
import { VignetteSection } from './vignette-section';

const fitMargin = 16;
const emptyDimensions = { width: 1000, height: 1000 };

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
  const {
    setCropDraft,
    editingCrop,
    vignette,
    vignetteScope,
    setVignetteDraft,
    editingVignette,
    showVignetteGuides,
    setShowVignetteGuides,
    changeVignette,
    areaScope,
    setAreaDraft,
    editingArea,
    cancelArea,
    defaultArea,
    draftArea,
    previousArea,
    showPreviousArea,
    rotateAnalysisArea,
    saveAnalysisArea,
    displayCrop,
    sourceCrop,
    displayedVignette,
    cropGeometry,
    cropped,
    output,
    cropCenterX,
    cropCenterY,
    cropAngle,
    draftAngle,
    draftPreview,
    rotateCropDraft,
    ratioFor,
    changeCropRatio,
    saveCrop,
  } = usePhotoGeometryTools({
    documentKey,
    loading,
    adjustments,
    adjust,
    negativeConversion,
    photo,
    previewPositive,
    sourceDimensions,
    orientation,
    crop,
    width,
    height,
    dimensions,
    savedCrop,
    setCrop,
  });
  const setFilmBasePoint = (point?: NeutralPoint) => {
    commitEdit();
    adjust(
      { filmBasePoint: point, filmBase: undefined },
      documentKey,
      point ? 'Sample film base' : 'Clear film base',
    );
  };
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
  const displayCropTransform = cropped;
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
  const updateComparisonSplit = (value: number) =>
    setComparisonSplit(Math.max(0, Math.min(100, Math.round(value))));
  const pickPhotoSample = (event: MouseEvent<HTMLDivElement>) => {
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
    const source = photoSamplePoint({
      local: { x: localX, y: localY },
      view: { x, y, scale },
      viewport,
      output,
      scan: dimensions,
      crop: cropped ? cropGeometry : undefined,
      orientation,
      revealFilmEdge: pickingFilmBase,
      canMapSource: pickingFilmBase || !!positive,
    });
    if (source === undefined) return;
    if (!source) {
      showPhotoFeedback(
        pickingFilmBase
          ? 'Click inside the scan on the unexposed film edge.'
          : 'Click inside the photo to sample a color.',
        'error',
      );
      return;
    }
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
  };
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
  const { canUndo, canRedo, undoLabel, redoLabel } = usePhotoHistoryCommands(
    historyDisabled,
    restoreHistory,
    historyStatus,
  );
  const exportStatus = exporting
    ? 'Exporting…'
    : loading
      ? 'Opening photo…'
      : `Export ${exportFormat.toUpperCase()}`;

  const [colorSection, toneSection, colorByToneSection] = adjustmentSections;
  const renderAdjustmentSection = ({
    module,
    title,
    icon: Icon,
    controls,
  }: (typeof adjustmentSections)[number]) => (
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
                  disabled={!positive || !!editingArea || !!editingVignette}
                  onClick={() => {
                    cancelFilmBasePicker();
                    cancelNeutralPicker();

                    setColorPicker(
                      activeColorPicker === mode ? null : { documentKey, mode },
                    );
                  }}
                >
                  {activeColorPicker !== mode && <Pipette aria-hidden="true" />}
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
          <p role="status" className="text-xs text-content-secondary">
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
                adjustments[field] === defaultNegativeAdjustments[field],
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
  );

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
      <PhotoCanvas
        host={host}
        navigation={navigation}
        scale={scale}
        sourceDimensions={sourceDimensions}
        x={x}
        y={y}
        fit={fit}
        photo={photo}
        neutralPicker={neutralPicker}

        activeColorPicker={activeColorPicker}
        pickingFilmBase={pickingFilmBase}
        pickPhotoSample={pickPhotoSample}
        compareImage={compareImage}
        adjustments={adjustments}
        orientation={orientation}
        displayCropTransform={displayCropTransform}
        cropAngle={cropAngle}
        width={width}
        cropCenterX={cropCenterX}
        height={height}
        cropCenterY={cropCenterY}
        output={output}
        displaySize={displaySize}
        photoFeedback={photoFeedback}
        detailLoading={detailLoading}
        rawDetailPending={rawDetailPending}
        loadingLabel={loadingLabel}
        onCancelLoading={onCancelLoading}
        draggingPhoto={draggingPhoto}
        embeddedLabel={embeddedLabel}
        size={size}
        layer={layer}
        draftPreview={draftPreview}
        alphaMatte={alphaMatte}
        comparisonRaw={comparisonRaw}
        displayImage={displayImage}
        positive={positive}
        comparisonSplit={comparisonSplit}
        embeddedSideLabel={embeddedSideLabel}
        draggingComparison={draggingComparison}
        viewport={viewport}
        setDraggingComparison={setDraggingComparison}
        updateComparisonSplit={updateComparisonSplit}
        setComparisonFile={setComparisonFile}
        editingArea={editingArea}
        areaViewKey={areaViewKey}
        displayCrop={displayCrop}
        draftArea={draftArea}
        showPreviousArea={showPreviousArea}
        previousArea={previousArea}
        rotateAnalysisArea={rotateAnalysisArea}
        setAreaDraft={setAreaDraft}
        sourceCrop={sourceCrop}
        editingVignette={editingVignette}
        boundsViewKey={boundsViewKey}
        displayedVignette={displayedVignette}

        setVignetteDraft={setVignetteDraft}
        loading={loading}
        editingCrop={editingCrop}
        showVignetteGuides={showVignetteGuides}
        renderAdjustments={renderAdjustments}
        documentKey={documentKey}
        dimensions={dimensions}
        disabled={disabled}
        beginEdit={beginEdit}
        changeVignette={changeVignette}
        cancelEdit={cancelEdit}
        commitEdit={commitEdit}
        ratioFor={ratioFor}
        draftAngle={draftAngle}
        rotateCropDraft={rotateCropDraft}
        setCropDraft={setCropDraft}
        histogramId={histogramId}
        histogramVisible={histogramVisible}
        scanHistogram={scanHistogram}
        previewPositive={previewPositive}
        conversion={conversion}
        filmRoll={filmRoll}
        rollThumbnails={rollThumbnails}
        settingsActions={settingsActions}
      />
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
      <PhotoSidebar
        sections={{
          photo: (
            <PhotoInfoSection photo={photo} width={width} height={height} />
          ),
          'raw-decoder': (
            <RawDecoderSection
              rawFile={rawFile}
              embeddedPreviewType={embeddedPreviewType}
              embeddedLabel={embeddedLabel}
              compareRequested={compareRequested}
              moduleSwitchDisabled={moduleSwitchDisabled}
              positive={positive}
              cancelFilmBasePicker={cancelFilmBasePicker}
              cancelNeutralPicker={cancelNeutralPicker}
              setColorPicker={setColorPicker}
              setComparisonSplit={setComparisonSplit}
              setDraggingComparison={setDraggingComparison}
              setComparisonFile={setComparisonFile}
              comparisonResult={comparisonResult}
              embeddedIsJpeg={embeddedIsJpeg}
              rawDecoder={rawDecoder}
              disabled={disabled}
              adjust={adjust}
              documentKey={documentKey}
              decoderPreview={decoderPreview}
              editInteraction={editInteraction}
            />
          ),
          inversion: (
            <NegativeConversionSection
              moduleSwitch={moduleSwitch}
              process={process}
              setProcess={setProcess}
              photo={photo}
              editingArea={editingArea}
              showPreviousArea={showPreviousArea}
              defaultArea={defaultArea}
              orientation={orientation}
              rotateAnalysisArea={rotateAnalysisArea}
              disabled={disabled}
              saveAnalysisArea={saveAnalysisArea}
              cancelArea={cancelArea}
              setAreaDraft={setAreaDraft}
              editingCrop={editingCrop}
              editingVignette={editingVignette}
              positive={positive}
              cancelFilmBasePicker={cancelFilmBasePicker}
              cancelNeutralPicker={cancelNeutralPicker}
              setColorPicker={setColorPicker}
              adjustments={adjustments}
              areaScope={areaScope}
              pickingFilmBase={pickingFilmBase}
              setFilmBasePicker={setFilmBasePicker}
              documentKey={documentKey}
              setFilmBasePoint={setFilmBasePoint}
              editInteraction={editInteraction}
              adjust={adjust}
              neutralPicker={neutralPicker}
              setNeutralPicker={setNeutralPicker}
              previewPositive={previewPositive}
              fullResult={fullResult}
              conversion={conversion}
              negativeConversion={negativeConversion}
            />
          ),
          color: photo && renderAdjustmentSection(colorSection),
          tone: photo && renderAdjustmentSection(toneSection),
          'input-levels': (
            <InputLevelsSection
              photo={photo}
              automaticLevels={automaticLevels}
              tonalRange={tonalRange}
              moduleSwitch={moduleSwitch}
              previewPositive={previewPositive}
              disabled={disabled}
              editingArea={editingArea}
              editingVignette={editingVignette}
              editingCrop={editingCrop}
              setTonalPoint={setTonalPoint}
              editInteraction={editInteraction}
              midtoneGamma={midtoneGamma}
              setMidtoneGamma={setMidtoneGamma}
              adjustments={adjustments}
              adjust={adjust}
              documentKey={documentKey}
            />
          ),
          vignette: (
            <VignetteSection
              photo={photo}
              moduleSwitch={moduleSwitch}
              editingVignette={editingVignette}
              disabled={disabled}
              vignette={vignette}
              adjustments={adjustments}
              adjust={adjust}
              documentKey={documentKey}
              setVignetteDraft={setVignetteDraft}
              editingArea={editingArea}
              editingCrop={editingCrop}
              positive={positive}
              cancelFilmBasePicker={cancelFilmBasePicker}
              cancelNeutralPicker={cancelNeutralPicker}
              setColorPicker={setColorPicker}
              vignetteScope={vignetteScope}
              editInteraction={editInteraction}
              changeVignette={changeVignette}
              showVignetteGuides={showVignetteGuides}
              setShowVignetteGuides={setShowVignetteGuides}
            />
          ),
          'color-by-tone': photo && renderAdjustmentSection(colorByToneSection),
          orientation: (
            <OrientationSection
              photo={photo}
              moduleSwitch={moduleSwitch}
              flips={flips}
              editingCrop={editingCrop}
              editingArea={editingArea}
              editingVignette={editingVignette}
              activePhotoId={activePhotoId}
              loading={loading}
              orientPhoto={orientPhoto}
              savedOrientation={savedOrientation}
            />
          ),
          crop: (
            <CropSection
              photo={photo}
              moduleSwitch={moduleSwitch}
              editingCrop={editingCrop}
              savedCrop={savedCrop}
              disabled={disabled}
              editingArea={editingArea}
              editingVignette={editingVignette}
              changeCropRatio={changeCropRatio}
              orientation={orientation}
              rotateCropDraft={rotateCropDraft}
              saveCrop={saveCrop}
              setCropDraft={setCropDraft}
              pickingFilmBase={pickingFilmBase}
              cancelNeutralPicker={cancelNeutralPicker}
              setColorPicker={setColorPicker}
              documentKey={documentKey}
            />
          ),
          metadata: (
            <MetadataSection
              photo={photo}
              analogMetadata={analogMetadata}
              moduleSwitchDisabled={moduleSwitchDisabled}
              updateAnalogMetadata={updateAnalogMetadata}
              loading={loading}
              exporting={exporting}
              beginEdit={beginEdit}
              commitEdit={commitEdit}
              nominalIso={nominalIso}
            />
          ),
          export: (
            <ExportSettingsSection
              exporting={exporting}
              exportFormat={exportFormat}
              setExportFormat={setExportFormat}
              tiffCompression={tiffCompression}
              setTiffCompression={setTiffCompression}
              jpegQuality={jpegQuality}
              setJpegQuality={setJpegQuality}
            />
          ),
        }}
        photo={photo}
        activePhotoId={activePhotoId}
        displaySize={displaySize}
        viewport={viewport}
        navigation={navigation}
        displayCropTransform={displayCropTransform}
        croppedOverview={croppedOverview}
        positive={positive}
        thumbnail={thumbnail}
        orientation={orientation}
        fit={fit}
        loading={loading}
        disabled={disabled}
        x={x}
        y={y}
        canClearEdits={canClearEdits}
        adjustments={adjustments}
        setResetAdjustmentsKey={setResetAdjustmentsKey}
        documentKey={documentKey}
        onClearEdits={onClearEdits}
        settingsActions={settingsActions}
        editActions={editActions}
      />
    </EditorWorkspace>
  );
}
