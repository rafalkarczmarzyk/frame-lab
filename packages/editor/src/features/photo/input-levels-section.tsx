import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { NumberField } from '@/components/ui/number-field';
import { RangeSlider } from '@/components/ui/range-slider';
import { Tooltip } from '@/components/ui/tooltip';
import { Contrast } from 'lucide-react';
import {
  decodeInputLevel,
  encodeInputLevel,
  inputLevelMax,
  midtoneGammaRange,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import type { PhotoModule } from '../../../../core/src/photo-modules';
import { type CropPreviewAnchor } from './crop-preview';
import { type LoadedPhoto } from './load-photo';
import { TonalInputHistogram } from './photo-histogram';
import type { AreaDraft, Preview, VignetteDraft } from './photo-sidebar-types';
import { type CropSettings } from './use-frame-edits';
export function InputLevelsSection({
  photo,
  automaticLevels,
  tonalRange,
  moduleSwitch,
  previewPositive,
  disabled,
  editingArea,
  editingVignette,
  editingCrop,
  setTonalPoint,
  editInteraction,
  midtoneGamma,
  setMidtoneGamma,
  adjustments,
  adjust,
  documentKey,
}: {
  photo: LoadedPhoto | null;
  automaticLevels: { black: number; white: number } | undefined;
  tonalRange:
    | Pick<
        import('../../../../core/src/color-negative').AnalysisLevels,
        'black' | 'white'
      >
    | undefined;
  moduleSwitch: (
    id: PhotoModule,
    title: string,
  ) => {
    checked: boolean;
    editableWhenOff: boolean;
    disabled: boolean;
    onCheckedChange: (enabled: boolean) => void;
  };
  previewPositive: Preview | undefined;
  disabled: boolean;
  editingArea: AreaDraft | undefined;
  editingVignette: VignetteDraft | undefined;
  editingCrop:
    (CropSettings & { key: string; previewAnchor?: CropPreviewAnchor }) | null;
  setTonalPoint: (endpoint: 'black' | 'white', level: number) => void;
  editInteraction: (label: string) => {
    begin: () => void;
    commit: () => void;
    cancel: () => void;
  };
  midtoneGamma: number;
  setMidtoneGamma: (value: number) => void;
  adjustments: NegativeAdjustments;
  adjust: (
    patch: Partial<NegativeAdjustments>,
    key?: string,
    label?: string,
    presetId?: string,
  ) => void;
  documentKey: string;
}) {
  return (
    <>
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
                    if (fraction <= 0) setMidtoneGamma(midtoneGammaRange.max);
                    else if (fraction >= 1)
                      setMidtoneGamma(midtoneGammaRange.min);
                    else setMidtoneGamma(Math.log2(fraction) / Math.log2(0.5));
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
                disabled || !!editingArea || !!editingVignette || !!editingCrop;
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
                      onValueChange={(next) => setTonalPoint(endpoint, next)}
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
    </>
  );
}
