import { useEffect, useMemo, useState } from 'react';
import { platform } from '@/lib/platform';

type WorkerResult = { image: ImageBitmap; overview: Blob } | { error: string };
type Result = { image: ImageBitmap; overviewUrl: string } | { error: string };
let rawWork = Promise.resolve();

export function useColorNegative(file: File | undefined) {
  const request = useMemo(() => ({ file }), [file]);
  const [rendered, setRendered] = useState<{
    request: typeof request;
    result: Result;
  }>();

  useEffect(() => {
    const { file } = request;
    if (!file) return;
    let active = true;
    let worker: Worker | undefined;
    let image: ImageBitmap | undefined;
    let overviewUrl: string | undefined;

    const fail = (error: string) => {
      if (active) setRendered({ request, result: { error } });
      worker?.terminate();
    };
    const render = (input: { linearPpm: ArrayBuffer } | { file: File }) => {
      if (!active) return;
      worker = new Worker(
        new URL('./color-negative.worker.ts', import.meta.url),
        {
          type: 'module',
        },
      );
      worker.onmessage = ({ data }: MessageEvent<WorkerResult>) => {
        if ('error' in data) {
          fail(data.error);
          return;
        }
        if (!active) {
          data.image.close();
          return;
        }
        image = data.image;
        overviewUrl = URL.createObjectURL(data.overview);
        setRendered({ request, result: { image, overviewUrl } });
        worker?.terminate();
      };
      worker.onerror = () => fail('Could not render the positive.');
      if ('linearPpm' in input) worker.postMessage(input, [input.linearPpm]);
      else worker.postMessage(input);
    };

    if (/\.cr3$/iu.test(file.name)) {
      rawWork = rawWork.then(async () => {
        if (!active) return;
        try {
          const decode = platform().decodeCr3Linear;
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
      worker?.terminate();
      image?.close();
      if (overviewUrl) URL.revokeObjectURL(overviewUrl);
    };
  }, [request]);

  return rendered?.request === request ? rendered.result : undefined;
}
