import { SidebarSection } from '@/components/layout/sidebar-section';
import { RangeField } from '@/components/ui/range-field';
import { Switch } from '@/components/ui/switch';
import { type Dispatch, type SetStateAction } from 'react';
import {
  type ColorPickerMode,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import { rawBaselineRange } from '../../../../core/src/raw-preview-match';
import type { ConversionResult, Preview } from './photo-sidebar-types';
export function RawDecoderSection({
  rawFile,
  embeddedPreviewType,
  embeddedLabel,
  compareRequested,
  moduleSwitchDisabled,
  positive,
  cancelFilmBasePicker,
  cancelNeutralPicker,
  setColorPicker,
  setComparisonSplit,
  setDraggingComparison,
  setComparisonFile,
  comparisonResult,
  embeddedIsJpeg,
  rawDecoder,
  disabled,
  adjust,
  documentKey,
  decoderPreview,
  editInteraction,
}: {
  rawFile: File | undefined;
  embeddedPreviewType: string | undefined;
  embeddedLabel: 'Embedded JPG' | 'Embedded Preview';
  compareRequested: boolean;
  moduleSwitchDisabled: boolean;
  positive: Preview | undefined;
  cancelFilmBasePicker: () => void;
  cancelNeutralPicker: () => void;
  setColorPicker: Dispatch<
    SetStateAction<{
      documentKey: string;
      mode: ColorPickerMode;
    } | null>
  >;
  setComparisonSplit: Dispatch<SetStateAction<number>>;
  setDraggingComparison: Dispatch<SetStateAction<boolean>>;
  setComparisonFile: Dispatch<SetStateAction<File | undefined>>;
  comparisonResult: ConversionResult | undefined;
  embeddedIsJpeg: boolean;
  rawDecoder: import('../../../../core/src/raw-preview-match').RawDecoderSettings;
  disabled: boolean;
  adjust: (
    patch: Partial<NegativeAdjustments>,
    key?: string,
    label?: string,
    presetId?: string,
  ) => void;
  documentKey: string;
  decoderPreview: Preview | undefined;
  editInteraction: (label: string) => {
    begin: () => void;
    commit: () => void;
    cancel: () => void;
  };
}) {
  return (
    <>
      {rawFile && (
        <SidebarSection
          id="raw-decoder"
          title="RAW Decoder"
          defaultOpen={false}
        >
          <div className="space-y-2">
            {embeddedPreviewType && (
              <>
                <Switch
                  label={`Compare with ${embeddedLabel}`}
                  checked={compareRequested}
                  disabled={moduleSwitchDisabled || !positive}
                  onCheckedChange={(checked) => {
                    if (checked) {
                      cancelFilmBasePicker();
                      cancelNeutralPicker();
                      setColorPicker(null);
                      setComparisonSplit(50);
                      setDraggingComparison(false);
                    }
                    setComparisonFile(checked ? rawFile : undefined);
                  }}
                />
                {compareRequested &&
                  comparisonResult &&
                  'error' in comparisonResult && (
                    <p role="status" className="text-xs text-content-secondary">
                      Could not render the RAW comparison.
                    </p>
                  )}
                <Switch
                  label={
                    embeddedIsJpeg
                      ? 'Match Embedded JPEG'
                      : 'Match Embedded Preview'
                  }
                  checked={rawDecoder.matchEmbeddedJpeg}
                  disabled={disabled}
                  onCheckedChange={(matchEmbeddedJpeg) =>
                    adjust(
                      { rawDecoder: { ...rawDecoder, matchEmbeddedJpeg } },
                      documentKey,
                      'Match embedded JPEG',
                    )
                  }
                />
                {rawDecoder.matchEmbeddedJpeg && decoderPreview && (
                  <p className="text-xs text-content-secondary">
                    {decoderPreview.rawMatch
                      ? `Auto brightness: ${decoderPreview.rawMatch.exposure.toFixed(2)} EV`
                      : 'No reliable match for the embedded preview'}
                    {decoderPreview.rawMatch &&
                      !decoderPreview.rawMatch.contrast && (
                        <span className="block">
                          No reliable contrast match
                        </span>
                      )}
                    {decoderPreview.rawMatch &&
                      !decoderPreview.rawMatch.color && (
                        <span className="block">No reliable color match</span>
                      )}
                  </p>
                )}
              </>
            )}
            <p className="text-xs">Baseline Exposure</p>
            <RangeField
              {...rawBaselineRange}
              label="Baseline Exposure"
              unit="EV"
              value={rawDecoder.baselineExposure}
              resetValue={0}
              disabled={disabled}
              interaction={editInteraction('RAW baseline exposure')}
              onValueChange={(baselineExposure) =>
                adjust(
                  { rawDecoder: { ...rawDecoder, baselineExposure } },
                  documentKey,
                  'RAW baseline exposure',
                )
              }
            />
          </div>
        </SidebarSection>
      )}
    </>
  );
}
