import {
  snapshotColorSettings,
  defaultNegativeAdjustments,
  type ColorSettings,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import { defaultRawDecoder } from '../../../../core/src/raw-preview-match';
import { originalOrientation } from '../../../../core/src/photo-orientation';
import type { AutoEnablePhotoModule } from '../../../../core/src/photo-modules';
import { adjustmentSections, conversionControls } from './adjustment-sections';
import type { FrameEdits } from './use-frame-edits';

type CopyableSettings = ColorSettings &
  Pick<
    NegativeAdjustments,
    'blackPoint' | 'whitePoint' | 'midtoneGamma' | 'vignette'
  > &
  Pick<FrameEdits, 'crop' | 'orientation' | 'process'> & {
    matchEmbeddedJpeg: boolean;
    baselineExposure: number;
    metadata: Omit<
      NonNullable<FrameEdits['metadata']>,
      'capturedAt' | 'enabled'
    >;
  };

export type CopySetting = keyof CopyableSettings;
export type CopiedPhotoSettings = Partial<CopyableSettings>;

export const copySettingGroups: readonly {
  title: string;
  module?: AutoEnablePhotoModule;
  rawOnly?: boolean;
  controls: readonly (readonly [CopySetting, string])[];
}[] = [
  {
    title: 'Orientation',
    module: 'orientation',
    controls: [['orientation', 'Rotation and flips']],
  },
  {
    title: 'Crop',
    module: 'crop',
    controls: [['crop', 'Bounds, aspect ratio and angle']],
  },
  {
    title: 'RAW Decoder',
    rawOnly: true,
    controls: [
      ['matchEmbeddedJpeg', 'Match Embedded Preview'],
      ['baselineExposure', 'Baseline Exposure'],
    ],
  },
  {
    title: 'Negative Conversion',
    module: 'inversion',
    controls: [['process', 'Conversion Type'], ...conversionControls],
  },
  {
    title: 'Input Levels',
    module: 'input-levels',
    controls: [
      ['blackPoint', 'Black Point'],
      ['midtoneGamma', 'Midtone Gamma'],
      ['whitePoint', 'White Point'],
    ],
  },
  {
    title: 'Vignette Correction',
    module: 'vignette',
    controls: [['vignette', 'Frame bounds, amount and radii']],
  },
  ...adjustmentSections,
  {
    title: 'Metadata',
    module: 'metadata',
    controls: [['metadata', 'Camera, lens, film and author']],
  },
];

export function copySettingsSnapshot(frame: FrameEdits): CopyableSettings {
  const adjustments: NegativeAdjustments =
    frame.adjustments ?? defaultNegativeAdjustments;
  const {
    camera = '',
    lens = '',
    film = '',
    author = '',
  } = frame.metadata ?? {};
  return {
    ...snapshotColorSettings(adjustments),
    blackPoint: adjustments.blackPoint,
    midtoneGamma: adjustments.midtoneGamma,
    whitePoint: adjustments.whitePoint,
    vignette: adjustments.vignette,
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
