import { useBlobUrl } from '@/hooks/use-blob-url';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Lightbulb } from 'lucide-react';
import { RangeField } from '@/components/ui/range-field';
import { confirmedRollFrame } from '../roll/confirmed-roll';
import { replacesPhotoSamples } from './photo-sample-replacement';
import { AppMenu } from '@/components/layout/app-menu';
import { EditorWorkspace } from '@/components/layout/editor-workspace';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import type { FilmRollPhoto } from '@/components/ui/film-roll';
import { IconButton } from '@/components/ui/icon-button';
import { SplitButton } from '@/components/ui/split-button';
import type Konva from 'konva';
import { ChartNoAxesColumn, Download, LoaderCircle } from 'lucide-react';
import {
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
  type ColorSettings,
  type NegativeAdjustments,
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
import { PhotoAdjustmentSection } from './photo-adjustment-section';
import { PhotoCanvas } from './photo-canvas';
import { PhotoSettingsActions } from './photo-settings-actions';
import {
  ExportSettingsSection,
  MetadataSection,
  PhotoInfoSection,
  PhotoSidebar,
} from './photo-sidebar';
import { PhotoZoomSlider } from './photo-zoom-slider';
import { RawDecoderSection } from './raw-decoder-section';
import { useColorNegative } from './use-color-negative';
import { useCroppedOverview } from './use-cropped-overview';
import { type useFrameEdits } from './use-frame-edits';
import { useNegativePreview } from './use-negative-preview';
import { usePhotoExport } from './use-photo-export';
import { usePhotoGeometryTools } from './use-photo-geometry-tools';
import { usePhotoHistoryCommands } from './use-photo-history-commands';
import { usePhotoSamplers } from './use-photo-samplers';
import { usePhotoView } from './use-photo-view';
import { useRawComparison } from './use-raw-comparison';
import { useRollThumbnails, type RollThumbnail } from './use-roll-thumbnails';
import { VignetteSection } from './vignette-section';

const fitMargin = 16;
const emptyDimensions = { width: 1000, height: 1000 };

export interface PhotoFeedback {
  message: string;
  tone: 'success' | 'error';
  revision: number;
}

function isMenuTextField(
  target: EventTarget | null,
): target is HTMLInputElement | HTMLTextAreaElement {
  return (
    (target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLInputElement &&
        /^(text|search|tel|url)$/.test(target.type))) &&
    !target.disabled
  );
}

export function NegativeWorkspace({
  photo,
  pendingPhotoId,
  savedRollPreviews,
  backgroundRollPreview,
  temporaryRollPreview,
  documentKey,
  viewKeys,
  filmRoll,
  onRecentThumbnails,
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
  addToRoll = false,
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
  registerExport,
}: {
  photo: LoadedPhoto | null;
  pendingPhotoId?: string;
  savedRollPreviews?: ReadonlyMap<string, string>;
  backgroundRollPreview?: Blob;
  temporaryRollPreview?: string;
  documentKey: string;
  viewKeys?: readonly string[];
  photoFeedback?: PhotoFeedback;
  showPhotoFeedback(message: string, tone?: PhotoFeedback['tone']): void;
  filmRoll?: (
    thumbnails: ReadonlyMap<string, RollThumbnail>,
    renderPhotoActions: (item: FilmRollPhoto) => ReactNode,
  ) => ReactNode;
  onRecentThumbnails?(thumbnails: ReadonlyMap<string, RollThumbnail>): void;
  zoomHost?: HTMLElement | null;
  historyHost?: HTMLElement | null;
  editMenuHost?: HTMLElement | null;
  presetToolbarHost?: HTMLElement | null;
  loading?: boolean;
  loadingLabel?: string;
  onCancelLoading?: () => void;
  draggingPhoto?: boolean;
  addToRoll?: boolean;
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
    rollFrameId?: string;
    resolveSource?: () => Promise<File>;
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
  registerExport?: (run: (() => void) | null) => void;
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
  const rollFrame = confirmedRollFrame(photo?.sourceFile);
  const negativeConversion = !!rollFrame || !renderAdjustments.bypassInversion;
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
    pendingBalance?: { adjustments: NegativeAdjustments; file?: File };
    balanceUnavailable?: boolean;
  } | null>(null);
  const [copiedSettings, setCopiedSettings] =
    useState<CopiedPhotoSettings | null>(null);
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
  const pendingBalance = copySource?.pendingBalance;
  const { result: copyPreview } = useColorNegative(
    pendingBalance?.file,
    pendingBalance?.adjustments ?? defaultNegativeAdjustments,
  );
  const currentCopyPreview =
    copyPreview &&
    'image' in copyPreview &&
    copyPreview.adjustments === pendingBalance?.adjustments
      ? copyPreview
      : undefined;
  const copyBalance = currentCopyPreview?.sampleStatus.colorBalance;
  const copyBalanceStatus =
    copySource?.balanceUnavailable || (copyPreview && 'error' in copyPreview)
      ? 'unavailable'
      : pendingBalance && !currentCopyPreview
        ? 'loading'
        : undefined;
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
      disabled={loading || exporting || batchBusy}
      onCopy={() => {
        const source = snapshot(id);
        const frame = exportPhotos.find((frame) => frame.id === id);
        const sampledColor = source.adjustments?.colorSample;
        const currentPreview =
          id === activePhotoId &&
          previewPositive?.adjustments === renderAdjustments &&
          renderAdjustments.colorSample === sampledColor
            ? previewPositive
            : undefined;
        const pendingBalance =
          addToRoll && frame && sampledColor && !currentPreview
            ? {
                adjustments: {
                  ...defaultNegativeAdjustments,
                  ...renderAdjustmentsByFrame.get(id),
                  colorSample: sampledColor,
                },
                file: frame.resolveSource ? undefined : frame.file,
              }
            : undefined;
        const request = {
          name,
          settings: copySettingsSnapshot(
            source,
            currentPreview?.sampleStatus.colorBalance,
          ),
          disabledModules: [
            ...(source.disabledModules ?? []),
            ...(source.metadata?.enabled ? [] : (['metadata'] as const)),
          ],
          rawSource: isRawFrame(id),
          sampleControlled: [
            ...(!addToRoll && sampledColor
              ? (['temperature', 'tint'] as const)
              : []),
            ...(source.adjustments?.neutralPoints
              ? (['redRatio', 'blueRatio'] as const)
              : []),
          ],
          pendingBalance,
        };
        setCopySource(request);
        if (pendingBalance && frame?.resolveSource) {
          void frame.resolveSource().then(
            (file) =>
              setCopySource((current) =>
                current === request
                  ? { ...request, pendingBalance: { ...pendingBalance, file } }
                  : current,
              ),
            () =>
              setCopySource((current) =>
                current === request
                  ? {
                      ...request,
                      pendingBalance: undefined,
                      balanceUnavailable: true,
                    }
                  : current,
              ),
          );
        }
      }}
      onPaste={() => {
        if (!copiedSettings) return;
        if (pasteSettings(id, copiedSettings, isRawFrame(id), addToRoll)) {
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
    embeddedPreviewType,
    embeddedIsJpeg,
    embeddedLabel,
    embeddedSideLabel,
    comparisonSplit,
    draggingComparison,
    setDraggingComparison,
    compareRequested,
    embeddedImage,
    rawDecoder,
    comparisonResult,
    comparisonRaw,
    decoderPreview,
    updateComparisonSplit,
    setComparisonEnabled,
    closeComparison,
  } = useRawComparison({ photo, previewPositive, rawFile, adjustments });
  const automaticLevels = rollFrame
    ? { black: 0, white: rollFrame.conversion.profile.white }
    : renderAdjustments.bypassInversion
      ? linearScanLevels
      : (adjustmentAnalysis(renderAdjustments) ??
        (previewPositive?.adjustments.filmBase === renderAdjustments.filmBase
          ? previewPositive?.defaultAnalysis
          : undefined));
  const tonalRange =
    automaticLevels && effectiveTonalRange(automaticLevels, renderAdjustments);
  const midtoneGamma = renderAdjustments.midtoneGamma ?? 1;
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
  const developedPreviewReady =
    !rollFrame || !!positive || (!!conversion && 'error' in conversion);
  useEffect(() => {
    if (!photo || !ready || !developedPreviewReady || !onPreviewReady) return;
    let secondFrame = 0;
    const frame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => onPreviewReady(photo));
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(secondFrame);
    };
  }, [photo, ready, developedPreviewReady, onPreviewReady]);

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
  const disabled = !photo || loading || !ready || exporting;
  const moduleSwitchDisabled =
    disabled || !!editingCrop || !!editingArea || !!editingVignette;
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
  // Draft render dimensions vary during slider gestures. Use the decode size.
  const previewSize = previewPositive?.sourceDimensions ?? photo?.image;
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
  const displayImage = positive?.image ?? (rollFrame ? undefined : image);
  const displayCropTransform = cropped;
  const {
    setColorPicker,
    setFilmBasePicker,
    cancelFilmBasePicker,
    pickingFilmBase,
    neutralPicker,
    setNeutralPicker,
    cancelNeutralPicker,
    activeColorPicker,
    setFilmBasePoint,
    pickPhotoSample,
    samplePointAt,
  } = usePhotoSamplers({
    photo,
    documentKey,
    adjustments,
    negativeConversion,
    crop,
    orientation,
    positive,
    commitEdit,
    adjust,
    editingCrop,
    editingArea,
    editingVignette,
    x,
    y,
    scale,
    viewport,
    output,
    dimensions,
    cropped,
    cropGeometry,
    showPhotoFeedback,
  });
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

  const compareImage =
    compareRequested &&
    comparisonRaw &&
    !pickingFilmBase &&
    !neutralPicker &&
    !activeColorPicker &&
    !editingCrop &&
    !editingArea &&
    !editingVignette
      ? embeddedImage
      : undefined;
  const toggleComparison = (checked: boolean) => {
    if (checked) {
      cancelFilmBasePicker();
      cancelNeutralPicker();
      setColorPicker(null);
    }
    setComparisonEnabled(checked);
  };
  const croppedOverview = useCroppedOverview(
    cropped ? positive?.image : undefined,
    sourceDimensions,
    crop,
    orientation,
  );

  const loadedExportPhotos = useMemo(
    () => exportPhotos.filter(({ resolveSource }) => !resolveSource),
    [exportPhotos],
  );
  const rollThumbnails = useRollThumbnails({
    frames: loadedExportPhotos,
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

  useEffect(
    () => onRecentThumbnails?.(rollThumbnails),
    [onRecentThumbnails, rollThumbnails],
  );

  const previewTarget = exportPhotos.find(
    ({ id }) => id === (pendingPhotoId ?? activePhotoId),
  );
  const previewFrameId = previewTarget?.rollFrameId;
  const showingRollPreview =
    !!previewFrameId && (!!pendingPhotoId || !positive);
  const backgroundPreviewUrl = useBlobUrl(
    showingRollPreview ? backgroundRollPreview : undefined,
  );
  const rollPreview = showingRollPreview
    ? {
        src:
          rollThumbnails.get(pendingPhotoId ?? activePhotoId)?.src ||
          savedRollPreviews?.get(previewFrameId) ||
          backgroundPreviewUrl ||
          temporaryRollPreview,
        failed: !pendingPhotoId && !!conversion && 'error' in conversion,
      }
    : undefined;

  const exportFile = exportPhotos.find(({ id }) => id === activePhotoId)?.file;
  const exportActive = () => {
    if (!exportFile || loading || exporting) return;
    void exportCurrent({
      file: exportFile,
      adjustments: renderAdjustments,
      orientation,
      crop,
      metadata: analogMetadata.enabled ? analogMetadata : undefined,
    });
  };
  useLayoutEffect(() => {
    registerExport?.(exportActive);
    return () => registerExport?.(null);
  });

  const historyDisabled =
    (!photo && !addToRoll) ||
    loading ||
    batchBusy ||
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

  const [menuTextField, setMenuTextField] = useState<
    HTMLInputElement | HTMLTextAreaElement | null
  >(null);
  useEffect(() => {
    if (!editMenuHost) return;
    const trackTextField = (event: FocusEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest('[aria-label="Application menu"], [role="menu"]')
      )
        return;
      setMenuTextField(isMenuTextField(target) ? target : null);
    };
    document.addEventListener('focusin', trackTextField);
    return () => document.removeEventListener('focusin', trackTextField);
  }, [editMenuHost]);

  const textField =
    menuTextField?.isConnected && !menuTextField.disabled
      ? menuTextField
      : null;
  const hasTextSelection =
    !!textField && textField.selectionStart !== textField.selectionEnd;
  const editText = async (command: 'cut' | 'copy' | 'paste' | 'selectAll') => {
    if (!textField?.isConnected || textField.disabled) return;
    textField.focus();
    if (command === 'selectAll') {
      textField.select();
      return;
    }
    try {
      if (command === 'paste') {
        const text = await navigator.clipboard.readText();
        if (document.activeElement === textField && !textField.readOnly && text)
          document.execCommand('insertText', false, text);
      } else if (!document.execCommand(command)) {
        throw new Error('Clipboard command unavailable.');
      }
    } catch {
      showPhotoFeedback(
        'Could not access the clipboard. Use your browser keyboard shortcut.',
        'error',
      );
    }
  };

  const {
    color: colorSection,
    tone: toneSection,
    'color-by-tone': colorByToneSection,
  } = adjustmentSections;

  const filmControls = rollFrame && (
    <RangeField
      label="Frame brightness"
      unit="EV"
      min={-4}
      max={4}
      step={0.1}
      value={adjustments.positiveBrightness ?? 0}
      onValueChange={(positiveBrightness) =>
        adjust({ positiveBrightness }, documentKey, 'Frame brightness')
      }
      interaction={editInteraction('Frame brightness')}
      resetValue={0}
      tooltip="Negative values darken the positive before tone mapping."
    />
  );
  return (
    <EditorWorkspace>
      {copySource && (
        <CopySettingsDialog
          sourceName={copySource.name}
          settings={
            copyBalance
              ? { ...copySource.settings, ...copyBalance }
              : copySource.settings
          }
          colorBalanceStatus={copyBalanceStatus}
          disabledModules={copySource.disabledModules}
          rawSource={copySource.rawSource}
          rollFrame={addToRoll}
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
              {
                label: 'Cut',
                separatorBefore: true,
                disabled: !hasTextSelection || textField?.readOnly,
                onSelect: () => void editText('cut'),
              },
              {
                label: 'Copy',
                disabled: !hasTextSelection,
                onSelect: () => void editText('copy'),
              },
              {
                label: 'Paste',
                disabled:
                  !textField ||
                  textField.readOnly ||
                  !navigator.clipboard?.readText,
                onSelect: () => void editText('paste'),
              },
              {
                label: 'Select All',
                disabled: !textField,
                onSelect: () => void editText('selectAll'),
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
              onClick={exportActive}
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
        samplePointAt={samplePointAt}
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
        addToRoll={addToRoll}
        embeddedLabel={embeddedLabel}
        size={size}
        layer={layer}
        draftPreview={draftPreview}
        alphaMatte={alphaMatte}
        comparisonRaw={comparisonRaw}
        displayImage={displayImage}
        rollPreview={rollPreview}
        positive={positive}
        comparisonSplit={comparisonSplit}
        embeddedSideLabel={embeddedSideLabel}
        draggingComparison={draggingComparison}
        viewport={viewport}
        setDraggingComparison={setDraggingComparison}
        updateComparisonSplit={updateComparisonSplit}
        closeComparison={closeComparison}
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
        onHideVignetteGuides={() => setShowVignetteGuides(false)}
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
      {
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
          isModified={(preset) => {
            if (!preset) return false;
            const current = snapshotColorSettings(adjustments);
            return (Object.keys(current) as (keyof ColorSettings)[]).some(
              (field) => preset.settings[field] !== current[field],
            );
          }}
          confirmApply={(preset) =>
            replacesPhotoSamples(adjustments, preset.settings)
          }
          disabled={!activePhotoId || loading || exporting}
          onApply={(preset) => {
            adjust(preset.settings, documentKey, 'Apply preset', preset.id);
          }}
        />
      }
      <PhotoSidebar
        sections={{
          photo: (
            <PhotoInfoSection photo={photo} width={width} height={height} />
          ),
          'raw-decoder': !rollFrame && (
            <RawDecoderSection
              rawFile={rawFile}
              embeddedPreviewType={embeddedPreviewType}
              embeddedLabel={embeddedLabel}
              compareRequested={compareRequested}
              toggleComparison={toggleComparison}
              moduleSwitchDisabled={moduleSwitchDisabled}
              positive={positive}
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
          inversion: rollFrame ? (
            <SidebarSection
              id="process"
              title="Negative Conversion"
              icon={<Lightbulb />}
              iconTone="primary"
            >
              {filmControls}
            </SidebarSection>
          ) : (
            <NegativeConversionSection
              filmControls={filmControls}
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
          color: photo && (
            <PhotoAdjustmentSection
              section={colorSection}
              moduleSwitch={moduleSwitch}
              activeColorPicker={activeColorPicker}
              positive={positive}
              editingArea={editingArea}
              editingVignette={editingVignette}
              cancelFilmBasePicker={cancelFilmBasePicker}
              cancelNeutralPicker={cancelNeutralPicker}
              setColorPicker={setColorPicker}
              documentKey={documentKey}
              renderAdjustments={renderAdjustments}
              previewPositive={previewPositive}
              adjustments={adjustments}
              editInteraction={editInteraction}
              adjust={adjust}
            />
          ),
          tone: photo && (
            <PhotoAdjustmentSection
              section={toneSection}
              moduleSwitch={moduleSwitch}
              activeColorPicker={activeColorPicker}
              positive={positive}
              editingArea={editingArea}
              editingVignette={editingVignette}
              cancelFilmBasePicker={cancelFilmBasePicker}
              cancelNeutralPicker={cancelNeutralPicker}
              setColorPicker={setColorPicker}
              documentKey={documentKey}
              renderAdjustments={renderAdjustments}
              previewPositive={previewPositive}
              adjustments={adjustments}
              editInteraction={editInteraction}
              adjust={adjust}
            />
          ),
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
          'color-by-tone': photo && (
            <PhotoAdjustmentSection
              section={colorByToneSection}
              moduleSwitch={moduleSwitch}
              activeColorPicker={activeColorPicker}
              positive={positive}
              editingArea={editingArea}
              editingVignette={editingVignette}
              cancelFilmBasePicker={cancelFilmBasePicker}
              cancelNeutralPicker={cancelNeutralPicker}
              setColorPicker={setColorPicker}
              documentKey={documentKey}
              renderAdjustments={renderAdjustments}
              previewPositive={previewPositive}
              adjustments={adjustments}
              editInteraction={editInteraction}
              adjust={adjust}
            />
          ),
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
