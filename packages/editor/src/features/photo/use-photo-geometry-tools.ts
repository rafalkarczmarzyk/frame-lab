import { useCallback, useEffect, useMemo, useState } from 'react';
import { defaultAnalysisArea } from '../../../../core/src/color-negative';
import {
  fullCrop,
  mapCrop,
  orientedCropGeometry,
  type CropRect,
  type FrameCrop,
} from '../../../../core/src/frame-crop';
import {
  orientPoint,
  unorientPoint,
  type PhotoOrientation,
} from '../../../../core/src/photo-orientation';
import { defaultVignette, vignetteRange } from '../../../../core/src/vignette';
import { previewCrop, type CropPreviewAnchor } from './crop-preview';
import { type LoadedPhoto } from './load-photo';
import type { Preview } from './photo-sidebar-types';
import { type CropSettings } from './use-frame-edits';
import { type VignetteControl } from './vignette-guides';
export function usePhotoGeometryTools({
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
}: {
  documentKey: string;
  loading: boolean;
  adjustments: import('../../../../core/src/color-negative').NegativeAdjustments;
  adjust: (
    patch: Partial<
      import('../../../../core/src/color-negative').NegativeAdjustments
    >,
    key?: string,
    label?: string,
    presetId?: string,
  ) => void;
  negativeConversion: boolean;
  photo: LoadedPhoto | null;
  previewPositive: Preview | undefined;
  sourceDimensions: { width: number; height: number };
  orientation: PhotoOrientation;
  crop: CropSettings;
  width: number;
  height: number;
  dimensions: { width: number; height: number };
  savedCrop: CropSettings;
  setCrop: (crop: CropSettings) => void;
}) {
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
    (crop.rect.x !== fullCrop.x ||
      crop.rect.y !== fullCrop.y ||
      crop.rect.width !== fullCrop.width ||
      crop.rect.height !== fullCrop.height ||
      crop.angle !== 0);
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

  return {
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
  };
}
