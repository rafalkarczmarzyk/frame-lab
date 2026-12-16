import { expect, it } from 'vitest';
import { defaultNegativeAdjustments } from '../../../../core/src/color-negative';
import {
  clearedPhotoSamples,
  replacesPhotoSamples,
} from './photo-sample-replacement';

it('detects loss of a saved sample even when the preset values already match', () => {
  const sampled = {
    ...defaultNegativeAdjustments,
    colorSample: { mode: 'neutral' as const, point: { x: 0.5, y: 0.5 } },
  };
  expect(replacesPhotoSamples(sampled, defaultNegativeAdjustments)).toBe(true);
  expect(replacesPhotoSamples(sampled, { exposure: 1 })).toBe(false);
  expect(clearedPhotoSamples({ temperature: 0 })).toHaveProperty('colorSample');
  expect(clearedPhotoSamples({ redRatio: 1 })).toHaveProperty('neutralPoints');
});
