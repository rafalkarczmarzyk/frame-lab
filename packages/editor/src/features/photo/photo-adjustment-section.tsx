import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { RangeField } from '@/components/ui/range-field';
import { RotateCcw } from 'lucide-react';
import { defaultNegativeAdjustments } from '../../../../core/src/color-negative';
import type { PhotoModule } from '../../../../core/src/photo-modules';
import { adjustmentSections } from './adjustment-sections';
import type { AreaDraft, Preview, VignetteDraft } from './photo-sidebar-types';
import { PhotoSampleField } from './photo-sample-field';
export function PhotoAdjustmentSection({
  section,
  moduleSwitch,
  activeColorPicker,
  positive,
  editingArea,
  editingVignette,
  cancelFilmBasePicker,
  cancelNeutralPicker,
  setColorPicker,
  documentKey,
  renderAdjustments,
  previewPositive,
  adjustments,
  editInteraction,
  adjust,
}: {
  section: (typeof adjustmentSections)[keyof typeof adjustmentSections];
  moduleSwitch: (
    id: PhotoModule,
    title: string,
  ) => {
    checked: boolean;
    editableWhenOff: boolean;
    disabled: boolean;
    onCheckedChange: (enabled: boolean) => void;
  };
  activeColorPicker:
    import('../../../../core/src/negative-adjustments').ColorPickerMode | null;
  positive: Preview | undefined;
  editingArea: AreaDraft | undefined;
  editingVignette: VignetteDraft | undefined;
  cancelFilmBasePicker: () => void;
  cancelNeutralPicker: () => void;
  setColorPicker: import('react').Dispatch<
    import('react').SetStateAction<{
      documentKey: string;
      mode: import('../../../../core/src/negative-adjustments').ColorPickerMode;
    } | null>
  >;
  documentKey: string;
  renderAdjustments: import('../../../../core/src/negative-adjustments').NegativeAdjustments;
  previewPositive: Preview | undefined;
  adjustments: import('../../../../core/src/negative-adjustments').NegativeAdjustments;
  editInteraction: (label: string) => {
    begin: () => void;
    commit: () => void;
    cancel: () => void;
  };
  adjust: (
    patch: Partial<
      import('../../../../core/src/negative-adjustments').NegativeAdjustments
    >,
    key?: string,
    label?: string,
    presetId?: string,
  ) => void;
}) {
  const { module, title, icon: Icon, controls } = section;
  return (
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
        <div className="mb-3 grid grid-cols-2 gap-3">
          {(
            [
              ['neutral', 'Pick neutral'],
              ['skin-tone', 'Pick skin tone'],
            ] as const
          ).map(([mode, label]) => (
            <PhotoSampleField
              key={mode}
              label={label}
              tooltip={
                mode === 'skin-tone'
                  ? 'Sample an evenly lit area of skin.'
                  : 'Sample a neutral gray area with visible detail.'
              }
              active={activeColorPicker === mode}
              disabled={!positive || !!editingArea || !!editingVignette}
              onPick={() => {
                cancelFilmBasePicker();
                cancelNeutralPicker();

                setColorPicker(
                  activeColorPicker === mode ? null : { documentKey, mode },
                );
              }}
            />
          ))}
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
}
