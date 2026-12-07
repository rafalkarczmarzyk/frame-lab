import type { RawPreviewMatch } from '../../../../core/src/raw-preview-match';
import { matchRawJpegReference } from './raw-jpeg-reference';
import {
  adjustmentAnalysis,
  analysisLevels,
  calibrateColorNegative,
  calibrateColorNegativeArea,
  type AnalysisLevels,
  type AreaAnalysis,
  calibrateNeutralSpots,
  type NeutralCalibration,
  type NeutralPoint,
  renderColorNegative,
  sampleFilmBase,
  type FilmBase,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import type { FrameCrop } from '../../../../core/src/frame-crop';
import { readLinearPpm, readRaster } from './read-negative-source';
import {
  measurePhotoHistogram,
  type HistogramMode,
  type PhotoHistogram,
} from './photo-histogram-data';

export type NegativeWorkerInput =
  | (({ linearPpm: ArrayBuffer } | { file: File }) & {
      histogramMode?: HistogramMode;
      jpegReference?: File;
    })
  | {
      neutralPoints: readonly [NeutralPoint, NeutralPoint];
      calibrationSettings: NegativeAdjustments;
    }
  | { analysisArea: FrameCrop | null; filmBase?: FilmBase }
  | ({ analysisArea: FrameCrop; filmBase?: FilmBase } & (
      { fullAnalysisFile: File } | { fullAnalysisPpm: ArrayBuffer }
    ))
  | { filmBasePoint: { x: number; y: number } }
  | { adjustments: NegativeAdjustments; draft: boolean };
export type NegativeWorkerResult =
  | {
      ready: true;
      dimensions: { width: number; height: number };
      scanHistogram?: PhotoHistogram;
      rawMatch?: RawPreviewMatch;
    }
  | {
      image: ImageBitmap;
      overview: Blob;
      defaultAnalysis: AnalysisLevels;
      positiveHistogram?: PhotoHistogram;
      tonalInputHistogram?: Uint32Array;
    }
  | { areaAnalysis: AreaAnalysis | undefined; defaultAnalysis?: AnalysisLevels }
  | { neutralCalibration: NeutralCalibration | undefined }
  | { filmBase: FilmBase | undefined }
  | { error: string };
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
    if ('filmBasePoint' in data) {
      self.postMessage({
        filmBase: frame && sampleFilmBase(frame, data.filmBasePoint),
      } satisfies NegativeWorkerResult);
      return;
    }
    if ('analysisArea' in data) {
      const area = data.analysisArea;
      const full = 'fullAnalysisFile' in data || 'fullAnalysisPpm' in data;
      const baseline =
        !full && frame ? defaultAnalysis(data.filmBase) : undefined;
      const source =
        'fullAnalysisFile' in data
          ? await readRaster(data.fullAnalysisFile, true)
          : 'fullAnalysisPpm' in data
            ? readLinearPpm(data.fullAnalysisPpm)
            : frame;
      const result =
        source && area
          ? calibrateColorNegativeArea(source, area, data.filmBase)
          : undefined;
      self.postMessage({
        areaAnalysis:
          area && result ? { area, ...analysisLevels(result) } : undefined,
        defaultAnalysis: baseline,
      } satisfies NegativeWorkerResult);
      return;
    }
    if ('neutralPoints' in data) {
      const { filmBase, referenceExponent, areaAnalysis, tonalAnalysis } =
        data.calibrationSettings;
      const automatic = areaAnalysis ?? tonalAnalysis;
      const source = frameWithBase(automatic?.base ?? filmBase);
      const calibrated = automatic
        ? {
            ...source,
            pivot: automatic.pivot,
            black: automatic.black,
            white: automatic.white,
          }
        : source;
      self.postMessage({
        neutralCalibration: calibrateNeutralSpots(
          calibrated,
          data.neutralPoints,
          referenceExponent,
        ),
      } satisfies NegativeWorkerResult);
      return;
    }
    if (!('adjustments' in data)) {
      const { rgb, width, height, alpha } =
        'linearPpm' in data
          ? readLinearPpm(data.linearPpm)
          : await readRaster(data.file);
      histogramMode = data.histogramMode;
      if (data.jpegReference)
        rawMatch = await matchRawJpegReference(
          { rgb, width, height },
          data.jpegReference,
        );
      const scanHistogram = histogramMode
        ? measurePhotoHistogram(rgb, width, height, alpha)
        : undefined;
      if (histogramMode !== 'scan')
        frame = calibrateColorNegative(rgb, width, height, alpha);
      self.postMessage({
        ready: true,
        dimensions: { width, height },
        scanHistogram,
        rawMatch,
      } satisfies NegativeWorkerResult);
      return;
    }
    const baseline =
      data.adjustments.automaticAnalysis ??
      defaultAnalysis(data.adjustments.filmBase);
    const base =
      adjustmentAnalysis(data.adjustments)?.base ?? data.adjustments.filmBase;
    const { rgba, width, height, tonalInputHistogram } = renderColorNegative(
      frameWithBase(base),
      { ...data.adjustments, rawMatch: data.adjustments.rawMatch ?? rawMatch },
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
