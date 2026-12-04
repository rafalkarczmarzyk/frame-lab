export type ThumbnailResult = { source: Blob } | { error: string };

self.onmessage = async ({ data: bitmap }: MessageEvent<ImageBitmap>) => {
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) throw Error('Could not create a photo thumbnail.');
    context.drawImage(bitmap, 0, 0);
    const source = await canvas.convertToBlob({ type: 'image/png' });
    self.postMessage({ source } satisfies ThumbnailResult);
  } catch {
    self.postMessage({
      error: 'Could not create a photo thumbnail.',
    } satisfies ThumbnailResult);
  } finally {
    bitmap.close();
  }
};
