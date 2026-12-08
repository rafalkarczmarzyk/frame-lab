import { fullCrop } from '../../../../core/src/frame-crop';
import type { VignetteCorrection } from '../../../../core/src/vignette';
export const defaultVignette: VignetteCorrection = {
  bounds: { rect: fullCrop, angle: 0 },
  amount: 0,
  startRadius: 50,
  fullStrengthRadius: 100,
};
export const vignetteControls = [
  ['amount', 'Amount', 'EV'],
  ['startRadius', 'Start Radius', '%'],
  ['fullStrengthRadius', 'Full Strength Radius', '%'],
] as const;

export const pickerButtonClassName =
  'size-9 min-w-0 rounded-full bg-button-secondary-base p-0 hover:bg-button-secondary-hover aria-pressed:outline-2 aria-pressed:outline-input-focus-ring';
