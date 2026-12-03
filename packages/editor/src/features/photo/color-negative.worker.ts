import {
  calibrateColorNegative,
  calibrateNeutralSpots,
  type NeutralCalibration,
  type NeutralPoint,
  renderColorNegative,
  sampleFilmBase,
  type FilmBase,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import {
  readBitmapPixels,
  readLinearPpm,
  readRaster,
} from './read-negative-source';
import {
  measurePhotoHistogram,
  type HistogramMode,
  type PhotoHistogram,
} from './photo-histogram-data';

export type NegativeWorkerInput =
  | (({ linearPpm: ArrayBuffer } | { file: File } | { bitmap: ImageBitmap }) & {
      histogramMode?: HistogramMode;
    })
  | {
      neutralPoints: readonly [NeutralPoint, NeutralPoint];
      calibrationSettings: NegativeAdjustments;
    }
  | { filmBasePoint: { x: number; y: number } }
  | { adjustments: NegativeAdjustments; draft: boolean };
export type NegativeWorkerResult =
  | { ready: true; scanHistogram?: PhotoHistogram }
  | { image: ImageBitmap; overview: Blob; positiveHistogram?: PhotoHistogram }
  | { neutralCalibration: NeutralCalibration | undefined }
  | { filmBase: FilmBase | undefined }
  | { error: string };
let frame: ReturnType<typeof calibrateColorNegative> | undefined;
let histogramMode: HistogramMode | undefined;
let sampledFrame:
  { base: FilmBase; frame: NonNullable<typeof frame> } | undefined;

function readPreviewBitmap(bitmap: ImageBitmap) {
  try {
    return readBitmapPixels(bitmap, true);
  } finally {
    bitmap.close();
  }
}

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

self.onmessage = async ({ data }: MessageEvent<NegativeWorkerInput>) => {
  try {
    if ('filmBasePoint' in data) {
      self.postMessage({
        filmBase: frame && sampleFilmBase(frame, data.filmBasePoint),
      } satisfies NegativeWorkerResult);
      return;
    }
    if ('neutralPoints' in data) {
      const { filmBase, referenceExponent } = data.calibrationSettings;
      self.postMessage({
        neutralCalibration: calibrateNeutralSpots(
          frameWithBase(filmBase),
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
          : 'bitmap' in data
            ? readPreviewBitmap(data.bitmap)
            : await readRaster(data.file);
      histogramMode = data.histogramMode;
      const scanHistogram = histogramMode
        ? measurePhotoHistogram(rgb, width, height, alpha)
        : undefined;
      if (histogramMode !== 'scan')
        frame = calibrateColorNegative(rgb, width, height, alpha);
      self.postMessage({
        ready: true,
        scanHistogram,
      } satisfies NegativeWorkerResult);
      return;
    }
    const base =
      data.adjustments.neutralAnalysis?.base ?? data.adjustments.filmBase;
    const { rgba, width, height } = renderColorNegative(
      frameWithBase(base),
      data.adjustments,
      data.draft ? 3 : 1,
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
      { image, overview, positiveHistogram } satisfies NegativeWorkerResult,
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
