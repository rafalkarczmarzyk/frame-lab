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

it('preserves the full sRGB transfer precision in a 16-bit scan ramp', () => {
  const size = 65_536;
  const frame = calibrateColorNegative(
    Uint16Array.from({ length: size * 3 }, (_, index) => Math.floor(index / 3)),
    256,
    256,
  );
  const { rgb } = renderColorNegative16(frame, {
    ...defaultNegativeAdjustments,
    bypassInversion: true,
  });
  let maxError = 0;
  for (let value = 0; value < size; value++) {
    const linear = value / 65_535;
    const srgb =
      linear <= 0.0031308
        ? 12.92 * linear
        : 1.055 * linear ** (1 / 2.4) - 0.055;
    maxError = Math.max(
      maxError,
      Math.abs(rgb[value * 3]! - Math.round(srgb * 65_535)),
    );
  }
  expect(rgb[8 * 3]).toBe(103);
  expect(maxError).toBeLessThanOrEqual(1);
});
