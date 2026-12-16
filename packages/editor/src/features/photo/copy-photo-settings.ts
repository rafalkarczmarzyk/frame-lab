import { photoSidebarOrder } from './photo-sidebar-order';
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
    controls: [['vignette', 'Frame bounds, amount and radii']],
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
