import { isRawSource } from './load-photo';
import { platform } from '@/lib/platform';
import type {
  AreaAnalysis,
  FilmBase,
} from '../../../../core/src/color-negative';
import type { FrameCrop } from '../../../../core/src/frame-crop';
import type {
  NegativeWorkerInput,
  NegativeWorkerResult,
} from './color-negative.worker';

export async function analyzeFullArea(
  file: File,
  analysisArea: FrameCrop,
  filmBase: FilmBase | undefined,
  signal: AbortSignal,
): Promise<AreaAnalysis | undefined> {
  const decode = platform().decodeRawPhotoLinearFull;
  let fullAnalysisPpm: ArrayBuffer | undefined;
  signal.throwIfAborted();
  if (isRawSource(file)) {
    if (!decode) throw Error('Full-resolution RAW decoding is unavailable.');
    const bytes = await file.arrayBuffer();
    signal.throwIfAborted();
    fullAnalysisPpm = await decode(bytes, signal);
  }
  signal.throwIfAborted();
  const input = {
    analysisArea,
    filmBase,
    ...(fullAnalysisPpm ? { fullAnalysisPpm } : { fullAnalysisFile: file }),
  } satisfies NegativeWorkerInput;
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL('./color-negative.worker.ts', import.meta.url),
      {
        type: 'module',
      },
    );
    const dispose = () => {
      signal.removeEventListener('abort', abort);
      worker.terminate();
    };
    const abort = () => {
      dispose();
      reject(signal.reason);
    };
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<NegativeWorkerResult>) => {
      dispose();
      if ('areaAnalysis' in data) resolve(data.areaAnalysis);
      else reject(Error('Could not analyze the full-resolution scan.'));
    };
    worker.onerror = () => {
      dispose();
      reject(Error('Could not analyze the full-resolution scan.'));
    };
    worker.postMessage(input, fullAnalysisPpm ? [fullAnalysisPpm] : []);
  });
}
