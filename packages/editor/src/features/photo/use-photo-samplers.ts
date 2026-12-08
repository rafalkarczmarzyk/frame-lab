import type { MouseEvent } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  type ColorPickerMode,
  type NeutralPoint,
} from '../../../../core/src/color-negative';
import { type PhotoOrientation } from '../../../../core/src/photo-orientation';
import { type LoadedPhoto } from './load-photo';
import type { PhotoFeedback } from './negative-workspace';
import { photoSamplePoint } from './photo-sample-point';
import type { AreaDraft, Preview, VignetteDraft } from './photo-sidebar-types';
export function usePhotoSamplers({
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
}: {
  photo: LoadedPhoto | null;
  documentKey: string;
  adjustments: import('../../../../core/src/color-negative').NegativeAdjustments;
  negativeConversion: boolean;
  crop: import('./use-frame-edits').CropSettings;
  orientation: PhotoOrientation;
  positive: Preview | undefined;
  commitEdit: () => void;
  adjust: (
    patch: Partial<
      import('../../../../core/src/color-negative').NegativeAdjustments
    >,
    key?: string,
    label?: string,
    presetId?: string,
  ) => void;
  editingCrop:
    | (import('./use-frame-edits').CropSettings & {
        key: string;
        previewAnchor?: import('./crop-preview').CropPreviewAnchor;
      })
    | null;
  editingArea: AreaDraft | undefined;
  editingVignette: VignetteDraft | undefined;
  x: number;
  y: number;
  scale: number;
  viewport: { width: number; height: number };
  output: { width: number; height: number };
  dimensions: { width: number; height: number };
  cropped: boolean;
  cropGeometry: {
    size: { width: number; height: number };
    width: number;
    height: number;
    left: number;
    top: number;
    centerX: number;
    centerY: number;
    angle: number;
  };
  showPhotoFeedback: (message: string, tone?: PhotoFeedback['tone']) => void;
}) {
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
  const setFilmBasePoint = (point?: NeutralPoint) => {
    commitEdit();
    adjust(
      { filmBasePoint: point, filmBase: undefined },
      documentKey,
      point ? 'Sample film base' : 'Clear film base',
    );
  };
  const samplePointAt = (local: NeutralPoint) => {
    if (
      editingCrop ||
      editingArea ||
      editingVignette ||
      (!pickingFilmBase && !activeColorPicker && !neutralPicker)
    )
      return;
    return photoSamplePoint({
      local,
      view: { x, y, scale },
      viewport,
      output,
      scan: dimensions,
      crop: cropped ? cropGeometry : undefined,
      orientation,
      revealFilmEdge: pickingFilmBase,
      canMapSource: pickingFilmBase || !!positive,
    });
  };
  const pickPhotoSample = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const source = samplePointAt({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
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

  return {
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
  };
}
