import { isRawSource } from './load-photo';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { platform } from '@/lib/platform';
import { previewRasterSize } from './read-negative-source';
import type {
  AnalysisLevels,
  AreaAnalysis,
  FilmBase,
  NeutralCalibration,
  NegativeAdjustments,
} from '../../../../core/src/color-negative';
import type {
  NegativeWorkerInput,
  NegativeWorkerResult,
} from './color-negative.worker';
import type { HistogramMode, PhotoHistogram } from './photo-histogram-data';

type Preview = {
  draft: boolean;
  image: ImageBitmap;
  overviewUrl: string;
  adjustments: NegativeAdjustments;
  sourceDimensions: { width: number; height: number };
  defaultAnalysis: AnalysisLevels;
  scanHistogram?: PhotoHistogram;
  positiveHistogram?: PhotoHistogram;
  tonalInputHistogram?: Uint32Array;
};
type Result = Preview | { error: string };
let rawWork = Promise.resolve();
const previewCacheBytes = 48 * 1024 * 1024;

function disposePreview(preview: Preview) {
  preview.image.close();
  URL.revokeObjectURL(preview.overviewUrl);
}
type SampleFilmBase = (
  point: { x: number; y: number },
  receive: (base: FilmBase | undefined) => void,
) => boolean;

type NeutralRequest = Extract<NegativeWorkerInput, { neutralPoints: unknown }>;
type SampleNeutral = (
  input: NeutralRequest,
  receive: (result: NeutralCalibration | undefined) => void,
) => boolean;

type AreaRequest = Extract<NegativeWorkerInput, { analysisArea: unknown }>;
type AnalyzeArea = (
  input: AreaRequest,
  receive: (
    result: AreaAnalysis | undefined,
    defaultAnalysis?: AnalysisLevels,
  ) => void,
) => boolean;

export function useColorNegative(
  file: File | undefined,
  adjustments: NegativeAdjustments,
  {
    fullResolution = false,
    liveFiles,
    raster,
    histogramMode,
  }: {
    fullResolution?: boolean;
    liveFiles?: ReadonlySet<File>;
    raster?: HTMLImageElement;
    histogramMode?: HistogramMode;
  } = {},
) {
  const request = useMemo(
    () => ({ file, fullResolution, raster, histogramMode }),
    [file, fullResolution, raster, histogramMode],
  );
  const [rendered, setRendered] = useState<{
    request: typeof request;
    result: Result;
  }>();
  const [measured, setMeasured] = useState<{
    request: typeof request;
    histogram: PhotoHistogram;
  }>();
  const latest = useRef(adjustments);
  const cache = useRef(new Map<File, Preview>());
  const cacheEnabled = liveFiles !== undefined;
  const sampleWorker = useRef<SampleFilmBase | null>(null);
  const requestFilmBase = useCallback<SampleFilmBase>(
    (point, receive) => sampleWorker.current?.(point, receive) ?? false,
    [],
  );
  const neutralWorker = useRef<SampleNeutral | null>(null);
  const requestNeutralCalibration = useCallback<SampleNeutral>(
    (input, receive) => neutralWorker.current?.(input, receive) ?? false,
    [],
  );
  const areaWorker = useRef<AnalyzeArea | null>(null);
  const requestAreaAnalysis = useCallback<AnalyzeArea>(
    (input, receive) => areaWorker.current?.(input, receive) ?? false,
    [],
  );
  const updateWorker = useRef<((next: NegativeAdjustments) => void) | null>(
    null,
  );
  const retirePreviews = useRef<((current?: Result) => void) | null>(null);

  useEffect(() => {
    latest.current = adjustments;
    updateWorker.current?.(adjustments);
  }, [adjustments]);

  useEffect(() => {
    const { file, fullResolution, raster, histogramMode } = request;
    if (!file) return;
    let active = true;
    const controller = new AbortController();
    let worker: Worker | undefined;
    const retainedPreviews = cache.current;
    let ready = false;
    let failed = false;
    let settled: Preview | undefined;
    let started = false;
    const retained =
      histogramMode === 'scan' ? undefined : retainedPreviews.get(file);
    if (retained) {
      retainedPreviews.delete(file);
      if (retained.adjustments === latest.current) {
        setRendered({ request, result: retained });
      } else {
        disposePreview(retained);
      }
    }
    const cached =
      retained?.adjustments === latest.current ? retained : undefined;
    let scanHistogram = cached?.scanHistogram;
    let sourceDimensions = cached?.sourceDimensions;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let desired = { adjustments: latest.current, draft: false };
    let inFlight: typeof desired | undefined;
    let lastSent: typeof desired | undefined;
    const previews = new Set<Preview>(cached ? [cached] : []);
    const retire = (current?: Result) => {
      for (const preview of previews) {
        if (preview === current) break;
        if (preview === settled) settled = undefined;
        disposePreview(preview);
        previews.delete(preview);
      }
    };
    retirePreviews.current = retire;

    const pump = () => {
      if (
        !ready ||
        histogramMode === 'scan' ||
        !worker ||
        inFlight ||
        desired === lastSent ||
        (fullResolution && desired.draft)
      )
        return;
      inFlight = lastSent = desired;
      worker.postMessage(inFlight satisfies NegativeWorkerInput);
    };
    const update = (next: NegativeAdjustments) => {
      if (histogramMode === 'scan' || desired.adjustments === next) return;
      clearTimeout(timer);
      desired = { adjustments: next, draft: true };
      start();
      if (!fullResolution) pump();
      timer = setTimeout(() => {
        desired = { adjustments: next, draft: false };
        pump();
      }, 150);
    };
    updateWorker.current = update;

    let onSample: Parameters<SampleFilmBase>[1] | undefined;
    let pendingSample: Parameters<SampleFilmBase>[0] | undefined;
    const sample: SampleFilmBase = (filmBasePoint, receive) => {
      if (onSample || (!ready && started)) return false;
      onSample = receive;
      if (worker && ready) {
        worker.postMessage({ filmBasePoint } satisfies NegativeWorkerInput);
      } else {
        pendingSample = filmBasePoint;
        start();
      }
      return true;
    };
    sampleWorker.current = sample;

    let onNeutral: Parameters<SampleNeutral>[1] | undefined;
    let pendingNeutral: NeutralRequest | undefined;
    const sampleNeutral: SampleNeutral = (input, receive) => {
      if (failed || onNeutral) return false;
      onNeutral = receive;
      if (worker && ready) worker.postMessage(input);
      else {
        pendingNeutral = input;
        start();
      }
      return true;
    };
    neutralWorker.current = sampleNeutral;

    let onArea: Parameters<AnalyzeArea>[1] | undefined;
    let pendingArea: AreaRequest | undefined;
    const analyzeArea: AnalyzeArea = (input, receive) => {
      if (failed || onArea) return false;
      onArea = receive;
      if (worker && ready) worker.postMessage(input);
      else {
        pendingArea = input;
        start();
      }
      return true;
    };
    areaWorker.current = analyzeArea;

    const fail = (error: string) => {
      failed = true;
      const receive = onSample;
      onSample = undefined;
      receive?.(undefined);
      onNeutral?.(undefined);
      onNeutral = undefined;
      onArea?.(undefined);
      onArea = undefined;
      ready = false;
      if (active) setRendered({ request, result: { error } });
      worker?.terminate();
    };
    const render = (
      input: Extract<
        NegativeWorkerInput,
        { file: File } | { linearPpm: ArrayBuffer } | { bitmap: ImageBitmap }
      >,
    ) => {
      if (!active) return;
      worker = new Worker(
        new URL('./color-negative.worker.ts', import.meta.url),
        {
          type: 'module',
        },
      );
      worker.onmessage = ({ data }: MessageEvent<NegativeWorkerResult>) => {
        if ('areaAnalysis' in data) {
          const receive = onArea;
          onArea = undefined;
          if (active) receive?.(data.areaAnalysis, data.defaultAnalysis);
          return;
        }
        if ('neutralCalibration' in data) {
          const receive = onNeutral;
          onNeutral = undefined;
          if (active) receive?.(data.neutralCalibration);
          return;
        }
        if ('filmBase' in data) {
          const receive = onSample;
          onSample = undefined;
          if (active) receive?.(data.filmBase);
          return;
        }
        if ('error' in data) {
          fail(data.error);
          return;
        }
        if ('ready' in data) {
          if (!active) return;
          sourceDimensions = data.dimensions;
          if (data.scanHistogram) {
            scanHistogram = data.scanHistogram;
            setMeasured({ request, histogram: scanHistogram });
          }
          ready = true;
          if (pendingSample) {
            worker?.postMessage({
              filmBasePoint: pendingSample,
            } satisfies NegativeWorkerInput);
            pendingSample = undefined;
          }
          if (pendingNeutral) {
            worker?.postMessage(pendingNeutral);
            pendingNeutral = undefined;
          }
          if (pendingArea) {
            worker?.postMessage(pendingArea);
            pendingArea = undefined;
          }
          if (desired.adjustments !== cached?.adjustments) pump();
          return;
        }
        if (!active) {
          data.image.close();
          return;
        }
        const completed = inFlight;
        inFlight = undefined;
        if (
          sourceDimensions &&
          completed &&
          (completed.draft || completed === desired)
        ) {
          const result = {
            image: data.image,
            draft: completed.draft,
            overviewUrl: URL.createObjectURL(data.overview),
            adjustments: completed.adjustments,
            sourceDimensions,
            defaultAnalysis: data.defaultAnalysis,
            scanHistogram,
            positiveHistogram: data.positiveHistogram,
            tonalInputHistogram: data.tonalInputHistogram,
          };
          if (!completed.draft) settled = result;
          previews.add(result);
          setRendered({ request, result });
        } else {
          data.image.close();
        }
        pump();
      };
      worker.onerror = () => fail('Could not render the positive.');
      const source = { ...input, histogramMode } satisfies NegativeWorkerInput;
      if ('linearPpm' in source) worker.postMessage(source, [source.linearPpm]);
      else if ('bitmap' in source) worker.postMessage(source, [source.bitmap]);
      else worker.postMessage(source);
    };

    function start() {
      if (started || !file) return;
      started = true;
      if (isRawSource(file)) {
        rawWork = rawWork.then(async () => {
          if (!active) return;
          try {
            const decode = fullResolution
              ? platform().decodeRawPhotoLinearFull
              : platform().decodeRawPhotoLinear;
            if (!decode) throw Error('Linear RAW decoding is unavailable.');
            const bytes = await file.arrayBuffer();
            controller.signal.throwIfAborted();
            render({ linearPpm: await decode(bytes, controller.signal) });
          } catch {
            if (active)
              fail('LibRaw could not decode this RAW file for conversion.');
          }
        });
      } else {
        void startRaster(file);
      }
    }

    async function startRaster(source: File) {
      let bitmap: ImageBitmap | undefined;
      try {
        if (raster) {
          const { width, height } = previewRasterSize(
            raster.naturalWidth,
            raster.naturalHeight,
          );
          bitmap = await createImageBitmap(raster, {
            resizeWidth: width,
            resizeHeight: height,
            resizeQuality: 'high',
          }).catch(() => undefined);
        }
        if (!active) return;
        if (bitmap) render({ bitmap });
        else render({ file: source });
      } catch {
        fail('Could not prepare the positive preview.');
      } finally {
        bitmap?.close();
      }
    }
    if (!cached) start();

    return () => {
      active = false;
      controller.abort();
      onSample = undefined;
      onNeutral = undefined;
      onArea = undefined;
      if (areaWorker.current === analyzeArea) areaWorker.current = null;
      if (neutralWorker.current === sampleNeutral) neutralWorker.current = null;
      if (sampleWorker.current === sample) sampleWorker.current = null;
      clearTimeout(timer);
      if (updateWorker.current === update) updateWorker.current = null;
      if (retirePreviews.current === retire) retirePreviews.current = null;
      worker?.terminate();
      const last = settled ?? cached;
      if (cacheEnabled && !fullResolution && last && previews.has(last)) {
        const bytes = (preview: Preview) =>
          preview.image.width * preview.image.height * 4;
        if (bytes(last) <= previewCacheBytes) {
          previews.delete(last);
          retainedPreviews.set(file, last);
          let total = 0;
          for (const preview of retainedPreviews.values())
            total += bytes(preview);
          for (const [key, preview] of retainedPreviews) {
            if (total <= previewCacheBytes && retainedPreviews.size <= 3) break;
            total -= bytes(preview);
            retainedPreviews.delete(key);
            disposePreview(preview);
          }
        }
      }
      retire();
    };
  }, [request, cacheEnabled]);

  useEffect(() => {
    for (const [key, preview] of cache.current) {
      if (liveFiles?.has(key)) continue;
      cache.current.delete(key);
      disposePreview(preview);
    }
  }, [liveFiles]);

  useEffect(() => {
    const previews = cache.current;
    return () => {
      for (const preview of previews.values()) disposePreview(preview);
      previews.clear();
    };
  }, []);

  const result = rendered?.request === request ? rendered.result : undefined;
  useEffect(() => {
    if (result) retirePreviews.current?.(result);
  }, [result]);

  const scanHistogram =
    measured?.request === request
      ? measured.histogram
      : result && 'image' in result
        ? result.scanHistogram
        : undefined;
  return {
    result,
    requestFilmBase,
    requestNeutralCalibration,
    requestAreaAnalysis,
    scanHistogram,
  };
}
