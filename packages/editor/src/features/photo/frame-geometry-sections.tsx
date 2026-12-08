import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { InlineInputGroup } from '@/components/ui/inline-input-group';
import { NumberField } from '@/components/ui/number-field';
import { Select } from '@/components/ui/select';
import {
  CornerUpLeft,
  CornerUpRight,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { type Dispatch, type SetStateAction } from 'react';
import { type ColorPickerMode } from '../../../../core/src/color-negative';
import type { PhotoModule } from '../../../../core/src/photo-modules';
import {
  type OrientationAction,
  type PhotoOrientation,
} from '../../../../core/src/photo-orientation';
import { type CropPreviewAnchor } from './crop-preview';
import { type LoadedPhoto } from './load-photo';
import type { AreaDraft, VignetteDraft } from './photo-sidebar-types';
import { defaultCrop, type CropSettings } from './use-frame-edits';
export function OrientationSection({
  photo,
  moduleSwitch,
  flips,
  editingCrop,
  editingArea,
  editingVignette,
  activePhotoId,
  loading,
  orientPhoto,
  savedOrientation,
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
  flips: { horizontal: boolean; vertical: boolean };
  editingCrop:
    (CropSettings & { key: string; previewAnchor?: CropPreviewAnchor }) | null;
  editingArea: AreaDraft | undefined;
  editingVignette: VignetteDraft | undefined;
  activePhotoId: string;
  loading: boolean;
  orientPhoto: (action: OrientationAction) => void;
  savedOrientation: PhotoOrientation;
}) {
  return (
    <>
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
                <div className="text-xs text-content-secondary">{label}</div>
                <InlineInputGroup label={label} className="control-segments">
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
    </>
  );
}
export function CropSection({
  photo,
  moduleSwitch,
  editingCrop,
  savedCrop,
  disabled,
  editingArea,
  editingVignette,
  changeCropRatio,
  orientation,
  rotateCropDraft,
  saveCrop,
  setCropDraft,
  pickingFilmBase,
  cancelNeutralPicker,
  setColorPicker,
  documentKey,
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
  editingCrop:
    (CropSettings & { key: string; previewAnchor?: CropPreviewAnchor }) | null;
  savedCrop: CropSettings;
  disabled: boolean;
  editingArea: AreaDraft | undefined;
  editingVignette: VignetteDraft | undefined;
  changeCropRatio: (settings: CropSettings) => void;
  orientation: PhotoOrientation;
  rotateCropDraft: (angle: number) => void;
  saveCrop: (settings: CropSettings) => void;
  setCropDraft: Dispatch<
    SetStateAction<
      (CropSettings & { key: string; previewAnchor?: CropPreviewAnchor }) | null
    >
  >;
  pickingFilmBase: boolean;
  cancelNeutralPicker: () => void;
  setColorPicker: Dispatch<
    SetStateAction<{
      documentKey: string;
      mode: ColorPickerMode;
    } | null>
  >;
  documentKey: string;
}) {
  return (
    <>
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
    </>
  );
}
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
