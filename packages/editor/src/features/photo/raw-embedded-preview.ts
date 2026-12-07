import { platform } from '@/lib/platform';
import { validateImageSize } from './limits';
import {
  estimateRawPreviewMatch,
  type LinearRawImage,
} from '../../../../core/src/raw-preview-match';
import { readCr3Preview } from './cr3-preview';
import { readBitmapPixels } from './read-negative-source';

const embeddedPreviews = new WeakMap<File, Promise<File | undefined>>();

export function readRawEmbeddedPreview(file: File) {
  const cached = embeddedPreviews.get(file);
  if (cached) return cached;
  const preview = extractEmbeddedPreview(file).catch(() => {
    // A temporary decoder failure must not make this file permanently ineligible.
    embeddedPreviews.delete(file);
    return undefined;
  });
  embeddedPreviews.set(file, preview);
  return preview;
}

async function extractEmbeddedPreview(file: File) {
  // Keep the direct container read for CR3. LibRaw handles the other formats
  // and acts as a fallback when a CR3 does not have a directly readable box.
  if (/\.cr3$/iu.test(file.name)) {
    const jpeg = await readCr3Preview(file).catch(() => undefined);
    if (jpeg) return jpeg;
  }

  const extract = platform().extractRawPreview;
  if (!extract) return;
  const preview = await extract(await file.arrayBuffer());
  if (!preview?.size) return;

  const bitmap = await createImageBitmap(preview);
  try {
    validateImageSize(bitmap.width, bitmap.height);
    if (preview.type === 'image/jpeg' || preview.type === 'image/png') {
      return new File(
        [preview],
        preview.type === 'image/jpeg' ? 'preview.jpg' : 'preview.png',
        { type: preview.type },
      );
    }
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(bitmap, 0, 0);
    const png = await canvas.convertToBlob({ type: 'image/png' });
    return new File([png], 'preview.png', { type: png.type });
  } finally {
    bitmap.close();
  }
}

export async function matchRawEmbeddedPreview(
  raw: LinearRawImage,
  reference: File,
) {
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(reference);
    return estimateRawPreviewMatch(raw, readBitmapPixels(bitmap, false, 256));
  } catch {
    // A reference failure must never prevent the RAW itself from opening.
    return undefined;
  } finally {
    bitmap?.close();
  }
}
