import { describe, expect, it } from 'vitest';
import {
  calibrateColorNegative,
  defaultNegativeAdjustments,
  renderColorNegative,
  renderColorNegative16,
} from './color-negative';

describe('Reference Exponent', () => {
  it('increases separation around the pivot in both preview and export', () => {
    const rgb = Uint16Array.of(0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3);
    const curve = Float32Array.of(0, 0.1, 0.25, 0.5);
    const frame = {
      ...calibrateColorNegative(rgb, 4, 1),
      curves: [curve, curve, curve],
      pivot: 0.25,
      white: 1,
    };
    const stronger = { ...defaultNegativeAdjustments, referenceExponent: 2 };
    const preview = renderColorNegative(frame, defaultNegativeAdjustments, 1);
    const strongerPreview = renderColorNegative(frame, stronger, 1);
    const exported = renderColorNegative16(frame, defaultNegativeAdjustments);
    const strongerExport = renderColorNegative16(frame, stronger);

    expect(strongerPreview.rgba[0]).toBe(0);
    expect(strongerPreview.rgba[4]).toBeLessThan(preview.rgba[4]!);
    expect(strongerPreview.rgba[8]).toBe(preview.rgba[8]);
    expect(strongerPreview.rgba[12]).toBeGreaterThan(preview.rgba[12]!);
    expect(strongerExport.rgb[0]).toBe(0);
    expect(strongerExport.rgb[3]).toBeLessThan(exported.rgb[3]!);
    expect(strongerExport.rgb[6]).toBe(exported.rgb[6]);
    expect(strongerExport.rgb[9]).toBeGreaterThan(exported.rgb[9]!);
  });
});
