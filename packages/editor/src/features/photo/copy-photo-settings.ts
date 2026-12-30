import { photoSidebarOrder } from './photo-sidebar-order';
import {
  snapshotColorSettings,
  defaultNegativeAdjustments,
  type ColorSettings,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import {
  defaultVignette,
  type VignetteCorrection,
} from '../../../../core/src/vignette';
import { defaultRawDecoder } from '../../../../core/src/raw-preview-match';
import { originalOrientation } from '../../../../core/src/photo-orientation';
import type { AutoEnablePhotoModule } from '../../../../core/src/photo-modules';
import { adjustmentSections, conversionControls } from './adjustment-sections';
import type { FrameEdits } from './use-frame-edits';

type CopyableSettings = ColorSettings &
  Pick<NegativeAdjustments, 'blackPoint' | 'whitePoint' | 'midtoneGamma'> &
  Pick<FrameEdits, 'crop' | 'orientation' | 'process'> & {
    positiveBrightness: number;
    vignetteBounds: VignetteCorrection['bounds'];
    vignetteCorrection: Omit<VignetteCorrection, 'bounds'>;
    matchEmbeddedJpeg: boolean;
    baselineExposure: number;
    metadata: Omit<
      NonNullable<FrameEdits['metadata']>,
      'capturedAt' | 'enabled'
    >;
  };

export type CopySetting = keyof CopyableSettings;
export type CopiedPhotoSettings = Partial<CopyableSettings>;

const { color, tone, 'color-by-tone': colorByTone } = adjustmentSections;

type CopySettingGroup = {
  title: string;
  module?: AutoEnablePhotoModule;
  rawOnly?: boolean;
  controls: readonly (readonly [CopySetting, string])[];
};

const groupsBySection: Partial<
  Record<(typeof photoSidebarOrder)[number], CopySettingGroup>
> = {
  'raw-decoder': {
    title: 'RAW Decoder',
    rawOnly: true,
    controls: [
      ['matchEmbeddedJpeg', 'Match Embedded Preview'],
      ['baselineExposure', 'Baseline Exposure'],
    ],
  },
  inversion: {
    title: 'Negative Conversion',
    module: 'inversion',
    controls: [['process', 'Conversion Type'], ...conversionControls],
  },
  color,
  tone,
  'input-levels': {
    title: 'Input Levels',
    module: 'input-levels',
    controls: [
      ['blackPoint', 'Black Point'],
      ['midtoneGamma', 'Midtone Gamma'],
      ['whitePoint', 'White Point'],
    ],
  },
  vignette: {
    title: 'Vignette Correction',
    module: 'vignette',
    controls: [
      ['vignetteCorrection', 'Amount and radii'],
      ['vignetteBounds', 'Frame bounds'],
    ],
  },
  'color-by-tone': colorByTone,
  orientation: {
    title: 'Orientation',
    module: 'orientation',
    controls: [['orientation', 'Rotation and flips']],
  },
  crop: {
    title: 'Crop',
    module: 'crop',
    controls: [['crop', 'Bounds, aspect ratio and angle']],
  },
  metadata: {
    title: 'Metadata',
    module: 'metadata',
    controls: [['metadata', 'Camera, lens, film and author']],
  },
};

export const copySettingGroups = photoSidebarOrder.flatMap((id) => {
  const group = groupsBySection[id];
  return group ? [group] : [];
});

const rollCopyModules = new Set<AutoEnablePhotoModule>([
  'color',
  'tone',
  'input-levels',
  'color-by-tone',
  'vignette',
]);

const frameBrightnessGroup: CopySettingGroup = {
  title: 'Negative Conversion',
  module: 'inversion',
  controls: [['positiveBrightness', 'Frame brightness']],
};

export const rollCopySettingGroups = [
  frameBrightnessGroup,
  ...copySettingGroups.filter(
    ({ module }) => module && rollCopyModules.has(module),
  ),
];

export function copySettingsSnapshot(
  frame: FrameEdits,
  colorBalance?: Pick<ColorSettings, 'temperature' | 'tint'>,
): CopyableSettings {
  const adjustments: NegativeAdjustments =
    frame.adjustments ?? defaultNegativeAdjustments;
  const {
    camera = '',
    lens = '',
    film = '',
    author = '',
  } = frame.metadata ?? {};
  const { bounds, ...vignetteCorrection } =
    adjustments.vignette ?? defaultVignette;
  return {
    ...snapshotColorSettings(adjustments),
    ...colorBalance,
    blackPoint: adjustments.blackPoint,
    midtoneGamma: adjustments.midtoneGamma,
    whitePoint: adjustments.whitePoint,
    positiveBrightness: adjustments.positiveBrightness ?? 0,
    vignetteBounds: bounds,
    vignetteCorrection,
    crop: frame.crop,
    orientation: frame.orientation ?? originalOrientation,
    process: frame.process ?? 'color-negative',
    ...(adjustments.rawDecoder ?? defaultRawDecoder),
    metadata: { camera, lens, film, author },
  };
}

export function selectCopySettings(
  settings: CopyableSettings,
  selected: ReadonlySet<CopySetting>,
): CopiedPhotoSettings {
  return Object.fromEntries(
    [...selected].map((setting) => [setting, settings[setting]]),
  );
}
