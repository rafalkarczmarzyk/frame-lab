import { readRawEmbeddedPreview } from './raw-embedded-preview';
import type { RawPreviewMatch } from '../../../../core/src/raw-preview-match';
import { isRawSource } from './load-photo';
import { useEffect, useMemo, useRef, useState } from 'react';
import { platform } from '@/lib/platform';
import type {
  AnalysisLevels,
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
  rawMatch?: RawPreviewMatch;
  embeddedPreviewType?: string;
  resolvedAdjustments: NegativeAdjustments;
  sampleStatus: Extract<
    NegativeWorkerResult,
    { image: ImageBitmap }
  >['sampleStatus'];
};
type Result = Preview | { error: string };
let rawWork = Promise.resolve();
const previewCacheBytes = 48 * 1024 * 1024;

function disposePreview(preview: Preview) {
  preview.image.close();
  URL.revokeObjectURL(preview.overviewUrl);
}
export function useColorNegative(
  file: File | undefined,
  adjustments: NegativeAdjustments,
  {
    fullResolution = false,
    liveFiles,
    histogramMode,
  }: {
    fullResolution?: boolean;
    liveFiles?: ReadonlySet<File>;
    histogramMode?: HistogramMode;
  } = {},
) {
  const request = useMemo(
    () => ({ file, fullResolution, histogramMode }),
    [file, fullResolution, histogramMode],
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
  const updateWorker = useRef<((next: NegativeAdjustments) => void) | null>(
    null,
  );
  const retirePreviews = useRef<((current?: Result) => void) | null>(null);

  useEffect(() => {
    latest.current = adjustments;
    updateWorker.current?.(adjustments);
  }, [adjustments]);

  useEffect(() => {
    const { file, fullResolution, histogramMode } = request;
    if (!file) return;
    let active = true;
    const controller = new AbortController();
    let worker: Worker | undefined;
    const retainedPreviews = cache.current;
    let ready = false;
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
    let rawMatch = cached?.rawMatch;
    let embeddedPreviewType = cached?.embeddedPreviewType;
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

    const fail = (error: string) => {
      ready = false;
      if (active) setRendered({ request, result: { error } });
      worker?.terminate();
    };
    const render = (
      input: Extract<
        NegativeWorkerInput,
        { file: File } | { linearPpm: ArrayBuffer }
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
        if ('error' in data) {
          fail(data.error);
          return;
        }
        if ('ready' in data) {
          if (!active) return;
          sourceDimensions = data.dimensions;
          rawMatch = data.rawMatch;
          embeddedPreviewType = data.embeddedPreviewType;
          if (data.scanHistogram) {
            scanHistogram = data.scanHistogram;
            setMeasured({ request, histogram: scanHistogram });
          }
          ready = true;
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
            rawMatch,
            embeddedPreviewType,
            sampleStatus: data.sampleStatus,
            resolvedAdjustments: data.resolvedAdjustments,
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
            const embeddedReference = fullResolution
              ? undefined
              : await readRawEmbeddedPreview(file);
            controller.signal.throwIfAborted();
            render({
              linearPpm: await decode(bytes, controller.signal),
              embeddedReference,
            });
          } catch {
            if (active)
              fail('LibRaw could not decode this RAW file for conversion.');
          }
        });
      } else {
        render({ file });
      }
    }

    if (!cached) start();

    return () => {
      active = false;
      controller.abort();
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
    scanHistogram,
  };
}
