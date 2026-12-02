import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { platform } from '@/lib/platform';
import type {
  FilmBase,
  NegativeAdjustments,
} from '../../../../core/src/color-negative';
import type {
  NegativeWorkerInput,
  NegativeWorkerResult,
} from './color-negative.worker';

type Preview = {
  image: ImageBitmap;
  overviewUrl: string;
  adjustments: NegativeAdjustments;
};
type Result = Preview | { error: string };
let rawWork = Promise.resolve();
type SampleFilmBase = (
  point: { x: number; y: number },
  receive: (base: FilmBase | undefined) => void,
) => boolean;

export function useColorNegative(
  file: File | undefined,
  adjustments: NegativeAdjustments,
  fullResolution = false,
) {
  const request = useMemo(
    () => ({ file, fullResolution }),
    [file, fullResolution],
  );
  const [rendered, setRendered] = useState<{
    request: typeof request;
    result: Result;
  }>();
  const latest = useRef(adjustments);
  const sampleWorker = useRef<SampleFilmBase | null>(null);
  const requestFilmBase = useCallback<SampleFilmBase>(
    (point, receive) => sampleWorker.current?.(point, receive) ?? false,
    [],
  );
  const updateWorker = useRef<((next: NegativeAdjustments) => void) | null>(
    null,
  );
  const retirePreviews = useRef<((current?: Result) => void) | null>(null);

  useEffect(() => {
    const { file, fullResolution } = request;
    if (!file) return;
    let active = true;
    let worker: Worker | undefined;
    let ready = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let desired = { adjustments: latest.current, draft: false };
    let inFlight: typeof desired | undefined;
    let lastSent: typeof desired | undefined;
    const previews = new Set<Preview>();
    const retire = (current?: Result) => {
      for (const preview of previews) {
        if (preview === current) break;
        preview.image.close();
        URL.revokeObjectURL(preview.overviewUrl);
        previews.delete(preview);
      }
    };
    retirePreviews.current = retire;

    const pump = () => {
      if (
        !ready ||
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
      if (desired.adjustments === next) return;
      clearTimeout(timer);
      desired = { adjustments: next, draft: true };
      if (!fullResolution) pump();
      timer = setTimeout(() => {
        desired = { adjustments: next, draft: false };
        pump();
      }, 150);
    };
    updateWorker.current = update;

    let onSample: Parameters<SampleFilmBase>[1] | undefined;
    const sample: SampleFilmBase = (filmBasePoint, receive) => {
      if (!worker || !ready || onSample) return false;
      onSample = receive;
      worker.postMessage({ filmBasePoint } satisfies NegativeWorkerInput);
      return true;
    };
    sampleWorker.current = sample;

    const fail = (error: string) => {
      const receive = onSample;
      onSample = undefined;
      receive?.(undefined);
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
          ready = true;
          pump();
          return;
        }
        if (!active) {
          data.image.close();
          return;
        }
        const completed = inFlight;
        inFlight = undefined;
        if (completed && (completed.draft || completed === desired)) {
          const result = {
            image: data.image,
            overviewUrl: URL.createObjectURL(data.overview),
            adjustments: completed.adjustments,
          };
          previews.add(result);
          setRendered({ request, result });
        } else {
          data.image.close();
        }
        pump();
      };
      worker.onerror = () => fail('Could not render the positive.');
      if ('linearPpm' in input) worker.postMessage(input, [input.linearPpm]);
      else worker.postMessage(input);
    };

    if (/\.cr3$/iu.test(file.name)) {
      rawWork = rawWork.then(async () => {
        if (!active) return;
        try {
          const decode = fullResolution
            ? platform().decodeCr3LinearFull
            : platform().decodeCr3Linear;
          if (!decode) throw Error('Linear RAW decoding is unavailable.');
          const bytes = await file.arrayBuffer();
          if (active) render({ linearPpm: await decode(bytes) });
        } catch {
          fail('LibRaw could not decode this CR3 for conversion.');
        }
      });
    } else {
      try {
        render({ file });
      } catch {
        fail('Could not prepare the positive preview.');
      }
    }

    return () => {
      active = false;
      onSample = undefined;
      if (sampleWorker.current === sample) sampleWorker.current = null;
      clearTimeout(timer);
      if (updateWorker.current === update) updateWorker.current = null;
      if (retirePreviews.current === retire) retirePreviews.current = null;
      worker?.terminate();
      retire();
    };
  }, [request]);

  useEffect(() => {
    latest.current = adjustments;
    updateWorker.current?.(adjustments);
  }, [adjustments]);

  const result = rendered?.request === request ? rendered.result : undefined;
  useEffect(() => {
    if (result) retirePreviews.current?.(result);
  }, [result]);

  return { result, requestFilmBase };
}
