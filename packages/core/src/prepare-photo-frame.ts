import type {
  AnalysisLevels,
  FilmBase,
  NegativeAdjustments,
} from './negative-adjustments';
import { calibrateColorNegative } from './negative-calibration';
import { applyRawDecoder, type RawPreviewMatch } from './raw-preview-match';

type LinearPhoto = {
  rgb: Uint16Array;
  width: number;
  height: number;
  alpha?: Uint8Array;
};

/** Apply decoder corrections before measuring the film base or tonal range. */
export function preparePhotoFrame(
  source: LinearPhoto,
  {
    raw,
    base,
    reference,
  }: {
    raw?: {
      settings?: NegativeAdjustments['rawDecoder'];
      match?: RawPreviewMatch;
    };
    base?: FilmBase;
    reference?: AnalysisLevels;
  } = {},
) {
  const { rgb, width, height, alpha } = source;
  return calibrateColorNegative(
    raw ? applyRawDecoder(rgb, raw.settings, raw.match) : rgb,
    width,
    height,
    alpha,
    base,
    reference,
  );
}
