import { type NeutralPoint } from '../../../../core/src/color-negative';
import { type FrameCrop } from '../../../../core/src/frame-crop';
import type { useColorNegative } from './use-color-negative';
export type ConversionResult = NonNullable<
  ReturnType<typeof useColorNegative>['result']
>;
export type AreaScope = {
  documentKey: string;
  negativeConversion: boolean;
  loading: boolean;
  source: File | undefined;
  filmBasePoint: NeutralPoint | undefined;
  referenceExponent: number;
  analysisArea: FrameCrop | undefined;
  neutralPoints: readonly [NeutralPoint, NeutralPoint] | undefined;
};
export type AreaDraft = {
  scope: AreaScope;
  original: FrameCrop;
  area?: FrameCrop;
  edited?: boolean;
};
export type VignetteDraft = {
  scope: { documentKey: string; loading: boolean; bounds: FrameCrop };
  bounds: FrameCrop;
};
export type Preview = Extract<ConversionResult, { image: ImageBitmap }>;
