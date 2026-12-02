import type { LoadedPhoto } from './load-photo';
import type { ThumbnailResult } from './photo-thumbnail.worker';

export async function photoThumbnail(
  photo: LoadedPhoto,
): Promise<{ source: Blob; positive: Blob }> {
  const { width, height } = photo.document.photo.dimensions;
  const scale = Math.min(1, 320 / Math.max(width, height));
  const bitmap = await createImageBitmap(photo.previewImage ?? photo.image, {
    resizeWidth: Math.max(1, Math.round(width * scale)),
    resizeHeight: Math.max(1, Math.round(height * scale)),
    resizeQuality: 'high',
  });
  let worker: Worker | undefined;
  try {
    worker = new Worker(
      new URL('./photo-thumbnail.worker.ts', import.meta.url),
      {
        type: 'module',
      },
    );
    const activeWorker = worker;
    return await new Promise((resolve, reject) => {
      activeWorker.onmessage = ({ data }: MessageEvent<ThumbnailResult>) => {
        if ('error' in data) reject(Error(data.error));
        else resolve(data);
      };
      const failed = () => reject(Error('Could not create a photo thumbnail.'));
      activeWorker.onerror = failed;
      activeWorker.onmessageerror = failed;
      activeWorker.postMessage(bitmap, [bitmap]);
    });
  } finally {
    worker?.terminate();
    bitmap.close();
  }
}
