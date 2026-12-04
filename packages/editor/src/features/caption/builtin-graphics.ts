import type { ImageAsset } from '../../../../core/src/inline-image';
import canonSource from '@/assets/canon.svg?raw';
import { svgIcon } from './svg-icons';
import { brandIcons } from './brand-icons';
import frameLabAppIcon from '@/assets/graphics/framelab-macos-icon.png?inline';

const frameLab = brandIcons.find((icon) => icon.name === 'framelab-logo')!;

const canon = svgIcon('canon', canonSource);

/** Built-in full-color graphics that can be inserted as inline images. */
export const builtinGraphics: readonly ImageAsset[] = [
  {
    id: 'framelab-logo',
    name: 'FrameLab logo',
    format: 'svg',
    source: frameLab.svg.replaceAll('currentColor', 'white'),
    width: frameLab.aspect,
    height: 1,
  },
  {
    id: 'canon-logo',
    name: 'Canon logo',
    format: 'svg',
    source: canon.svg,
    width: canon.aspect,
    height: 1,
  },
  {
    id: 'framelab-app-icon',
    name: 'FrameLab app icon',
    format: 'png',
    source: frameLabAppIcon,
    width: 512,
    height: 512,
  },
];
