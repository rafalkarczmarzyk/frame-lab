import {
  prepareRollFrame,
  resolveRollPhotoEdits,
  type RollConversion,
} from '../../../../core/src/roll-development';
import { preparePhotoFrame } from '../../../../core/src/prepare-photo-frame';
import type { RawPreviewMatch } from '../../../../core/src/raw-preview-match';
import {
  matchRawEmbeddedPreview,
  type RawEmbeddedPreview,
} from './raw-embedded-preview';
import {
  adjustmentAnalysis,
  analysisLevels,
  calibrateColorNegative,
  type AnalysisLevels,
  renderColorNegative,
  resolvePhotoSamples,
  type FilmBase,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import { readLinearPpm, readRaster } from './read-negative-source';
import {
  measurePhotoHistogram,
  type HistogramMode,
  type PhotoHistogram,
} from './photo-histogram-data';

export type NegativeWorkerInput =
  | (({ linearPpm: ArrayBuffer } | { file: File }) & {
      histogramMode?: HistogramMode;
      roll?: RollConversion;
      embeddedReference?: RawEmbeddedPreview;
    })
  | { adjustments: NegativeAdjustments; draft: boolean };
export type NegativeWorkerResult =
  | {
      ready: true;
      dimensions: { width: number; height: number };
      scanHistogram?: PhotoHistogram;
      rawMatch?: RawPreviewMatch;
      embeddedPreviewType?: string;
    }
  | {
      image: ImageBitmap;
      overview: Blob;
      defaultAnalysis: AnalysisLevels;
      sampleStatus: ReturnType<typeof resolvePhotoSamples>['sampleStatus'];
      resolvedAdjustments: NegativeAdjustments;
      positiveHistogram?: PhotoHistogram;
      tonalInputHistogram?: Uint32Array;
    }
  | { error: string };
let rollSource:
  | (Parameters<typeof prepareRollFrame>[0] & { conversion: RollConversion })
  | undefined;
let rollOffset: number | undefined;
let rollFrame: ReturnType<typeof prepareRollFrame>['frame'];
let rawSource: ReturnType<typeof readLinearPpm> | undefined;
let decoderKey: string | undefined;
let frame: ReturnType<typeof calibrateColorNegative> | undefined;
let histogramMode: HistogramMode | undefined;
let rawMatch: RawPreviewMatch | undefined;
let defaultAnalysisCache:
  { filmBase?: FilmBase; levels: AnalysisLevels } | undefined;
let sampledFrame:
  { base: FilmBase; frame: NonNullable<typeof frame> } | undefined;

function frameWithBase(base?: FilmBase) {
  if (!frame) throw Error('The scan is not ready.');
  if (!base) return frame;
  if (
    !sampledFrame ||
    !base.every((value, index) => value === sampledFrame?.base[index])
  ) {
    sampledFrame = {
      base,
      frame: calibrateColorNegative(
        frame.rgb,
        frame.width,
        frame.height,
        frame.alpha,
        base,
      ),
    };
  }
  return sampledFrame.frame;
}

function defaultAnalysis(filmBase?: FilmBase) {
  if (
    !defaultAnalysisCache ||
    defaultAnalysisCache.filmBase?.some(
      (value, i) => value !== filmBase?.[i],
    ) ||
    (defaultAnalysisCache.filmBase === undefined && filmBase !== undefined)
  ) {
    defaultAnalysisCache = {
      filmBase,
      levels: analysisLevels(frameWithBase(filmBase)),
    };
  }
  return defaultAnalysisCache.levels;
}

self.onmessage = async ({ data }: MessageEvent<NegativeWorkerInput>) => {
  try {
    if (!('adjustments' in data)) {
      const { rgb, width, height, alpha } =
        'linearPpm' in data
          ? readLinearPpm(data.linearPpm)
          : await readRaster(data.file);
      histogramMode = data.histogramMode;
      if (data.embeddedReference)
        rawMatch = await matchRawEmbeddedPreview(
          { rgb, width, height },
          data.embeddedReference,
        );
      const scanHistogram = histogramMode
        ? measurePhotoHistogram(rgb, width, height, alpha)
        : undefined;
      if (histogramMode !== 'scan') {
        if (data.roll) {
          rollSource = {
            rgb,
            width,
            height,
            alpha,
            ...data.roll.scan,
            conversion: data.roll,
          };
        } else if ('linearPpm' in data)
          rawSource = { rgb, width, height, alpha: undefined };
        else frame = preparePhotoFrame({ rgb, width, height, alpha });
      }
      self.postMessage({
        ready: true,
        dimensions: { width, height },
        scanHistogram,
        rawMatch,
        embeddedPreviewType: data.embeddedReference?.sourceType,
      } satisfies NegativeWorkerResult);
      return;
    }
    const offset =
      (rollSource?.conversion.exposureOffset ?? 0) +
      (data.adjustments.scanExposureOffset ?? 0);
    if (rollSource && (!rollFrame || rollOffset !== offset)) {
      const { conversion } = rollSource;
      const result = prepareRollFrame(
        rollSource,
        conversion.profile,
        conversion.calibration,
        offset,
        conversion.brightness,
      );
      if (!result.frame)
        throw Error('This scan needs a compatible film calibration.');
      rollFrame = result.frame;
      rollOffset = offset;
    }
    if (rawSource) {
      const decoderSettings = data.adjustments.rawDecoder;
      const decoderMatch = data.adjustments.rawMatch ?? rawMatch;
      const negative = !data.adjustments.bypassInversion;
      const key = JSON.stringify([decoderSettings, decoderMatch, negative]);
      if (key !== decoderKey) {
        frame = preparePhotoFrame(rawSource, {
          raw: { settings: decoderSettings, match: decoderMatch },
          negative,
        });
        decoderKey = key;
        sampledFrame = undefined;
        defaultAnalysisCache = undefined;
      }
    }
    const base =
      adjustmentAnalysis(data.adjustments)?.base ?? data.adjustments.filmBase;
    const sampled: ReturnType<typeof resolvePhotoSamples> = rollFrame
      ? resolveRollPhotoEdits(rollFrame, data.adjustments)
      : resolvePhotoSamples(frameWithBase(base), data.adjustments);
    const baseline = rollFrame
      ? analysisLevels(rollFrame)
      : (sampled.adjustments.automaticAnalysis ??
        defaultAnalysis(sampled.adjustments.filmBase));
    const { rgba, width, height, tonalInputHistogram } = renderColorNegative(
      sampled.frame,
      sampled.adjustments,
      data.draft ? 3 : 1,
      histogramMode === 'both',
    );
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw Error('Could not render the positive.');
    context.putImageData(new ImageData(rgba, width, height), 0, 0);
    const scale = Math.min(1, 320 / Math.max(width, height));
    const overviewCanvas = new OffscreenCanvas(
      Math.max(1, Math.round(width * scale)),
      Math.max(1, Math.round(height * scale)),
    );
    const overviewContext = overviewCanvas.getContext('2d');
    if (!overviewContext)
      throw Error('Could not render the positive overview.');
    overviewContext.drawImage(
      canvas,
      0,
      0,
      overviewCanvas.width,
      overviewCanvas.height,
    );
    const overview = await overviewCanvas.convertToBlob();
    const image = canvas.transferToImageBitmap();
    const positiveHistogram =
      histogramMode === 'both'
        ? measurePhotoHistogram(rgba, width, height)
        : undefined;
    self.postMessage(
      {
        image,
        overview,
        defaultAnalysis: baseline,
        sampleStatus: sampled.sampleStatus,
        resolvedAdjustments: sampled.adjustments,
        positiveHistogram,
        tonalInputHistogram,
      } satisfies NegativeWorkerResult,
      { transfer: [image] },
    );
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error
          ? error.message
          : 'Could not render the positive.',
    } satisfies NegativeWorkerResult);
  }
};
