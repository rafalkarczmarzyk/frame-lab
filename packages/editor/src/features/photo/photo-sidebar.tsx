import { PhotoIcon } from '@/components/icons/photo-icon';
import {
  ToolSidebar,
  ToolSidebarFooter,
} from '@/components/layout/editor-workspace';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RangeField } from '@/components/ui/range-field';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Select } from '@/components/ui/select';
import { defaultExportQuality } from '@/lib/export-preferences';
import { formatBytes } from '@/lib/format-bytes';
import { Download, Tags } from 'lucide-react';
import {
  Fragment,
  useId,
  type Dispatch,
  type JSX,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from 'react';
import {
  defaultNegativeAdjustments,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import { type PhotoOrientation } from '../../../../core/src/photo-orientation';
import type { PhotoExportFormat } from './export-photo';
import { type LoadedPhoto } from './load-photo';
import { MetadataSuggestionField } from './metadata-suggestion-field';
import { PhotoNavigator } from './photo-navigator';
import { photoSidebarOrder } from './photo-sidebar-order';
import type { Preview } from './photo-sidebar-types';
import type { usePhotoView } from './use-photo-view';

export function PhotoInfoSection({
  photo,
  width,
  height,
}: {
  photo: LoadedPhoto | null;
  width: number;
  height: number;
}) {
  return (
    <>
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
    </>
  );
}

export function MetadataSection({
  photo,
  analogMetadata,
  moduleSwitchDisabled,
  updateAnalogMetadata,
  loading,
  exporting,
  beginEdit,
  commitEdit,
  nominalIso,
}: {
  photo: LoadedPhoto | null;
  analogMetadata: import('./analog-export-metadata').AnalogMetadata;
  moduleSwitchDisabled: boolean;
  updateAnalogMetadata: (
    patch: Partial<import('./analog-export-metadata').AnalogMetadata>,
  ) => void;
  loading: boolean;
  exporting: boolean;
  beginEdit: (label: string) => void;
  commitEdit: () => void;
  nominalIso: number | undefined;
}) {
  return (
    <>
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
              <p className="text-xs text-content-secondary">ISO {nominalIso}</p>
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
    </>
  );
}

export function ExportSettingsSection({
  exporting,
  exportFormat,
  setExportFormat,
  tiffCompression,
  setTiffCompression,
  jpegQuality,
  setJpegQuality,
}: {
  exporting: boolean;
  exportFormat: PhotoExportFormat;
  setExportFormat: Dispatch<SetStateAction<PhotoExportFormat>>;
  tiffCompression: import('./export-tiff').TiffCompression;
  setTiffCompression: Dispatch<
    SetStateAction<import('./export-tiff').TiffCompression>
  >;
  jpegQuality: number;
  setJpegQuality: Dispatch<SetStateAction<number>>;
}) {
  const compressionId = useId();
  return (
    <>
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
                  onValueChange={(value) => setJpegQuality(Math.round(value))}
                  disabled={exporting}
                />
              </div>
            </div>
          )}
        </fieldset>
      </SidebarSection>
    </>
  );
}

export function PhotoSidebar({
  sections,
  photo,
  activePhotoId,
  displaySize,
  viewport,
  navigation,
  displayCropTransform,
  croppedOverview,
  positive,
  thumbnail,
  orientation,
  fit,
  loading,
  disabled,
  overviewStart,
  x,
  y,
  canClearEdits,
  adjustments,
  setResetAdjustmentsKey,
  documentKey,
  onClearEdits,
  settingsActions,
  editActions,
}: {
  sections: Record<(typeof photoSidebarOrder)[number], ReactNode>;
  photo: LoadedPhoto | null;
  activePhotoId: string;
  displaySize: { width: number; height: number };
  viewport: { width: number; height: number };
  navigation: ReturnType<typeof usePhotoView>;
  displayCropTransform: boolean;
  croppedOverview: string;
  positive: Preview | undefined;
  thumbnail: string | undefined;
  orientation: PhotoOrientation;
  fit: boolean;
  loading: boolean;
  disabled: boolean;
  overviewStart: RefObject<{ x: number; y: number }>;
  x: number;
  y: number;
  canClearEdits: boolean;
  adjustments: NegativeAdjustments;
  setResetAdjustmentsKey: Dispatch<SetStateAction<string | null>>;
  documentKey: string;
  onClearEdits: () => void;
  settingsActions: (
    placement: 'sidebar' | 'film',
    id: string,
    name: string,
  ) => JSX.Element;
  editActions: ReactNode;
}) {
  return (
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
        {photoSidebarOrder.map((id) => (
          <Fragment key={id}>{sections[id]}</Fragment>
        ))}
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
  );
}

const fitMargin = 16;

const analogMetadataFields = [
  ['camera', 'Camera'],
  ['lens', 'Lens'],
  ['film', 'Film'],
] as const;
