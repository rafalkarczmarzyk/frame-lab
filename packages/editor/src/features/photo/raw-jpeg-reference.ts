import {
  estimateRawPreviewMatch,
  type LinearRawImage,
} from '../../../../core/src/raw-preview-match';
import { readCr3Preview } from './cr3-preview';
import { readBitmapPixels } from './read-negative-source';

export function readRawJpegReference(file: File) {
  // CR3 previews are extracted from a known container box. A JPEG generated
  // by a platform decoder is only a fallback image, never a camera reference.
  return /\.cr3$/iu.test(file.name)
    ? readCr3Preview(file).catch(() => undefined)
    : Promise.resolve(undefined);
}

export async function matchRawJpegReference(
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
