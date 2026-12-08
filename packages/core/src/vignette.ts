import { fullCrop, type FrameCrop } from './frame-crop';

export interface VignetteCorrection {
  bounds: FrameCrop;
  amount: number;
  startRadius: number;
  fullStrengthRadius: number;
}

export const defaultVignette: VignetteCorrection = {
  bounds: { rect: fullCrop, angle: 0 },
  amount: 0,
  startRadius: 50,
  fullStrengthRadius: 100,
};

export const vignetteRange = {
  amount: { min: -4, max: 4, step: 0.05 },
  radius: { min: 0, max: 200, step: 1 },
};

export function vignetteGeometry(
  { rect }: FrameCrop,
  width: number,
  height: number,
) {
  return {
    centerX: (rect.x + rect.width / 2) * width,
    centerY: (rect.y + rect.height / 2) * height,
    cornerRadius: Math.hypot(rect.width * width, rect.height * height) / 2,
  };
}

export function prepareVignette(
  correction: VignetteCorrection | undefined,
  width: number,
  height: number,
) {
  if (!correction?.amount) return undefined;
  const { centerX, centerY, cornerRadius } = vignetteGeometry(
    correction.bounds,
    width,
    height,
  );
  const start = (correction.startRadius / 100) * cornerRadius;
  const full = (correction.fullStrengthRadius / 100) * cornerRadius;
  const fullGain = 2 ** correction.amount;
  const squaredX = Float64Array.from(
    { length: width },
    (_, x) => (x + 0.5 - centerX) ** 2,
  );
  return (x: number, y: number) => {
    const squaredRadius = squaredX[x]! + (y + 0.5 - centerY) ** 2;
    if (squaredRadius <= start ** 2) return 1;
    if (squaredRadius >= full ** 2) return fullGain;
    const t = (Math.sqrt(squaredRadius) - start) / (full - start);
    return 2 ** (correction.amount * t * t * (3 - 2 * t));
  };
}
