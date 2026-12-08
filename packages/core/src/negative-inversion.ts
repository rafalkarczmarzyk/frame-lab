import {
  type FilmBase,
  type NegativeAdjustments,
} from './negative-adjustments';

const levels = 65_536;

export const channelPowers = [1.16, 1.08, 0.93];

export function inversionCurves(filmBase: FilmBase) {
  return channelPowers.map((power, channel) =>
    Float32Array.from({ length: levels }, (_, value) =>
      invertChannel(value, filmBase[channel]!, power),
    ),
  );
}

export function invertChannel(value: number, base: number, power: number) {
  const transmission = Math.max(0.0001, Math.min(1, value / base));
  return Math.expm1(-Math.log(transmission) * power);
}

export function prepareInversion(
  curves: ReturnType<typeof inversionCurves>,
  filmBase: FilmBase,
  pivot: number,
  adjustments: NegativeAdjustments,
) {
  const exponent = adjustments.referenceExponent ?? 1;
  // Scale all three inversion powers together and preserve the neutral pivot.
  const pivotScale = pivot / Math.expm1(Math.log1p(pivot) * exponent);
  const ratios = [adjustments.redRatio ?? 1, 1, adjustments.blueRatio ?? 1];
  return curves.map((curve, channel) => {
    const ratio = ratios[channel]!;
    if (ratio !== 1)
      return Float64Array.from(
        curve,
        (_, value) =>
          invertChannel(
            value,
            filmBase[channel]!,
            channelPowers[channel]! * ratio * exponent,
          ) * pivotScale,
      );
    if (exponent === 1) return curve;
    return Float64Array.from(
      curve,
      (value) => Math.expm1(Math.log1p(value) * exponent) * pivotScale,
    );
  });
}
