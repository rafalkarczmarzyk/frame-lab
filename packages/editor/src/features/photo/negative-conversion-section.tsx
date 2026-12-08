import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { InlineInputGroup } from '@/components/ui/inline-input-group';
import { NumberField } from '@/components/ui/number-field';
import { RangeField } from '@/components/ui/range-field';
import { Select } from '@/components/ui/select';
import { Crop, Lightbulb, Pipette, RotateCcw } from 'lucide-react';
import { type Dispatch, type SetStateAction } from 'react';
import {
  defaultNegativeAdjustments,
  inversionRatio,
  type ColorPickerMode,
  type NegativeAdjustments,
  type NeutralPoint,
} from '../../../../core/src/color-negative';
import { type FrameCrop } from '../../../../core/src/frame-crop';
import type { PhotoModule } from '../../../../core/src/photo-modules';
import { type PhotoOrientation } from '../../../../core/src/photo-orientation';
import { type CropPreviewAnchor } from './crop-preview';
import { type LoadedPhoto } from './load-photo';
import type {
  AreaDraft,
  ConversionResult,
  Preview,
  VignetteDraft,
} from './photo-sidebar-types';
import { type CropSettings } from './use-frame-edits';
export function NegativeConversionSection({
  moduleSwitch,
  process,
  setProcess,
  photo,
  editingArea,
  showPreviousArea,
  defaultArea,
  orientation,
  rotateAnalysisArea,
  disabled,
  saveAnalysisArea,
  cancelArea,
  setAreaDraft,
  editingCrop,
  editingVignette,
  positive,
  cancelFilmBasePicker,
  cancelNeutralPicker,
  setColorPicker,
  adjustments,
  areaScope,
  pickingFilmBase,
  setFilmBasePicker,
  documentKey,
  setFilmBasePoint,
  editInteraction,
  adjust,
  neutralPicker,
  setNeutralPicker,
  previewPositive,
  fullResult,
  conversion,
  negativeConversion,
}: {
  moduleSwitch: (
    id: PhotoModule,
    title: string,
  ) => {
    checked: boolean;
    editableWhenOff: boolean;
    disabled: boolean;
    onCheckedChange: (enabled: boolean) => void;
  };
  process: 'color-negative';
  setProcess: (
    process: NonNullable<import('./use-frame-edits').FrameEdits['process']>,
  ) => void;
  photo: LoadedPhoto | null;
  editingArea: AreaDraft | undefined;
  showPreviousArea: boolean;
  defaultArea: FrameCrop;
  orientation: PhotoOrientation;
  rotateAnalysisArea: (angle: number) => void;
  disabled: boolean;
  saveAnalysisArea: () => void;
  cancelArea: () => void;
  setAreaDraft: Dispatch<
    SetStateAction<
      | {
          scope: {
            documentKey: string;
            negativeConversion: boolean;
            loading: boolean;
            source: File | undefined;
            filmBasePoint: NeutralPoint | undefined;
            referenceExponent: number;
            analysisArea: FrameCrop | undefined;
            neutralPoints: readonly [NeutralPoint, NeutralPoint] | undefined;
          };
          original: FrameCrop;
          area?: FrameCrop;
          edited?: boolean;
        }
      | undefined
    >
  >;
  editingCrop:
    (CropSettings & { key: string; previewAnchor?: CropPreviewAnchor }) | null;
  editingVignette: VignetteDraft | undefined;
  positive: Preview | undefined;
  cancelFilmBasePicker: () => void;
  cancelNeutralPicker: () => void;
  setColorPicker: Dispatch<
    SetStateAction<{
      documentKey: string;
      mode: ColorPickerMode;
    } | null>
  >;
  adjustments: NegativeAdjustments;
  areaScope: {
    documentKey: string;
    negativeConversion: boolean;
    loading: boolean;
    source: File | undefined;
    filmBasePoint: NeutralPoint | undefined;
    referenceExponent: number;
    analysisArea: FrameCrop | undefined;
    neutralPoints: readonly [NeutralPoint, NeutralPoint] | undefined;
  };
  pickingFilmBase: boolean;
  setFilmBasePicker: Dispatch<SetStateAction<string | null>>;
  documentKey: string;
  setFilmBasePoint: (point?: NeutralPoint) => void;
  editInteraction: (label: string) => {
    begin: () => void;
    commit: () => void;
    cancel: () => void;
  };
  adjust: (
    patch: Partial<NegativeAdjustments>,
    key?: string,
    label?: string,
    presetId?: string,
  ) => void;
  neutralPicker: { first?: NeutralPoint } | undefined;
  setNeutralPicker: (picker: { first?: NeutralPoint }) => void;
  previewPositive: Preview | undefined;
  fullResult: ConversionResult | undefined;
  conversion: ConversionResult | undefined;
  negativeConversion: boolean;
}) {
  return (
    <>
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
                                  previewPositive?.sampleStatus.redRatio ?? 1,
                                blueRatio:
                                  previewPositive?.sampleStatus.blueRatio ?? 1,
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
    </>
  );
}
const processOptions = [{ value: 'color-negative', label: 'Color Negative' }];
