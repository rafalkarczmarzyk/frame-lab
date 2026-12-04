import { Contrast, Palette } from 'lucide-react';

export const adjustmentSections = [
  {
    title: 'Color',
    icon: Palette,
    controls: [
      ['temperature', 'Temperature'],
      ['tint', 'Tint'],
      ['saturation', 'Saturation'],
    ],
  },
  {
    title: 'Color by tone',
    icon: Palette,
    controls: [
      ['shadowTemperature', 'Shadow temperature'],
      ['shadowTint', 'Shadow tint'],
      ['highlightTemperature', 'Highlight temperature'],
      ['highlightTint', 'Highlight tint'],
    ],
  },
  {
    title: 'Tone',
    icon: Contrast,
    controls: [
      ['exposure', 'Exposure'],
      ['contrast', 'Contrast'],
      ['highlights', 'Highlights'],
      ['shadows', 'Shadows'],
      ['whites', 'Whites'],
      ['blacks', 'Blacks'],
    ],
  },
] as const;
