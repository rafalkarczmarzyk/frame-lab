import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { RangeField } from '@/components/ui/range-field';
import { Switch } from '@/components/ui/switch';
import { Aperture, Crop } from 'lucide-react';
import { type Dispatch, type SetStateAction } from 'react';
import {
  type ColorPickerMode,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import { fullCrop } from '../../../../core/src/frame-crop';
import type { PhotoModule } from '../../../../core/src/photo-modules';
import {
  vignetteRange,
  type VignetteCorrection,
} from '../../../../core/src/vignette';
import { type CropPreviewAnchor } from './crop-preview';
import { type LoadedPhoto } from './load-photo';
import type { AreaDraft, Preview, VignetteDraft } from './photo-sidebar-types';
import { type CropSettings } from './use-frame-edits';
import { type VignetteControl } from './vignette-guides';
export function VignetteSection({
  photo,
  moduleSwitch,
  editingVignette,
  disabled,
  vignette,
  adjustments,
  adjust,
  documentKey,
  setVignetteDraft,
  editingArea,
  editingCrop,
  positive,
  cancelFilmBasePicker,
  cancelNeutralPicker,
  setColorPicker,
  vignetteScope,
  editInteraction,
  changeVignette,
  showVignetteGuides,
  setShowVignetteGuides,
}: {
  photo: LoadedPhoto | null;
  moduleSwitch: (
    id: PhotoModule,
    title: string,
  ) => {
    checked: boolean;
    editableWhenOff: boolean;
    disabled: boolean;
    onCheckedChange: (enabled: boolean) => void;
  };
  editingVignette: VignetteDraft | undefined;
  disabled: boolean;
  vignette: VignetteCorrection;
  adjustments: NegativeAdjustments;
  adjust: (
    patch: Partial<NegativeAdjustments>,
    key?: string,
    label?: string,
    presetId?: string,
  ) => void;
  documentKey: string;
  setVignetteDraft: Dispatch<SetStateAction<VignetteDraft | undefined>>;
  editingArea: AreaDraft | undefined;
  editingCrop:
    (CropSettings & { key: string; previewAnchor?: CropPreviewAnchor }) | null;
  positive: Preview | undefined;
  cancelFilmBasePicker: () => void;
  cancelNeutralPicker: () => void;
  setColorPicker: Dispatch<
    SetStateAction<{
      documentKey: string;
      mode: ColorPickerMode;
    } | null>
  >;
  vignetteScope: VignetteDraft['scope'];
  editInteraction: (label: string) => {
    begin: () => void;
    commit: () => void;
    cancel: () => void;
  };
  changeVignette: (field: VignetteControl, value: number) => void;
  showVignetteGuides: boolean;
  setShowVignetteGuides: Dispatch<SetStateAction<boolean>>;
}) {
  return (
    <>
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
                    min={range.min + (field === 'fullStrengthRadius' ? 1 : 0)}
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
                disabled || !!editingVignette || !!editingCrop || !!editingArea
              }
            />
          </div>
        </SidebarSection>
      )}
    </>
  );
}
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
