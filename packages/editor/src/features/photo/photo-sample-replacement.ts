import type { NegativeAdjustments } from '../../../../core/src/color-negative';

export function clearedPhotoSamples(
  patch: Partial<NegativeAdjustments>,
): Partial<NegativeAdjustments> {
  return {
    ...(Object.hasOwn(patch, 'temperature') || Object.hasOwn(patch, 'tint')
      ? { colorSample: undefined }
      : {}),
    ...(Object.hasOwn(patch, 'redRatio') || Object.hasOwn(patch, 'blueRatio')
      ? { neutralPoints: undefined }
      : {}),
  };
}

export function replacesPhotoSamples(
  adjustments: NegativeAdjustments,
  patch: Partial<NegativeAdjustments>,
) {
  const cleared = clearedPhotoSamples(patch);
  return (
    (!!adjustments.colorSample && Object.hasOwn(cleared, 'colorSample')) ||
    (!!adjustments.neutralPoints && Object.hasOwn(cleared, 'neutralPoints'))
  );
}
