import { platform, type RawPhotoInfo } from '@/lib/platform';
import { validateImageSize } from './limits';
import {
  estimateRawPreviewMatch,
  type LinearRawImage,
} from '../../../../core/src/raw-preview-match';
import { readCr3Preview } from './cr3-preview';
import { readBitmapPixels } from './read-negative-source';

export interface RawEmbeddedPreview {
  image: File;
  sourceType: string;
}

const embeddedPreviews = new WeakMap<
  File,
  Promise<RawEmbeddedPreview | undefined>
>();
const rawInfo = new WeakMap<File, Promise<RawPhotoInfo | undefined>>();

export function readRawInfo(file: File) {
  const cached = rawInfo.get(file);
  if (cached) return cached;
  const identify = platform().identifyRaw;
  if (!identify) return Promise.resolve(undefined);
  const info = file
    .arrayBuffer()
    .then(identify)
    .catch(() => undefined);
  rawInfo.set(file, info);
  return info;
}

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

async function extractEmbeddedPreview(
  file: File,
): Promise<RawEmbeddedPreview | undefined> {
  // Keep the direct container read for CR3. LibRaw handles the other formats
  // and acts as a fallback when a CR3 does not have a directly readable box.
  const direct = /\.cr3$/iu.test(file.name)
    ? await readCr3Preview(file).catch(() => undefined)
    : undefined;
  const extract = platform().extractRawPreview;
  const preview =
    direct ?? (extract ? await extract(await file.arrayBuffer()) : undefined);
  if (!preview?.size) return;

  const raw = readRawInfo(file);
  const bitmap = await createImageBitmap(preview);
  try {
    validateImageSize(bitmap.width, bitmap.height);
    const info = await raw;
    // The browser has already applied the thumbnail's own EXIF orientation.
    // RAW may carry an additional camera rotation absent from the thumbnail.
    const swapAxes =
      info &&
      (info.flip === 5 || info.flip === 6) &&
      info.width < info.height !== bitmap.width < bitmap.height &&
      bitmap.width !== bitmap.height &&
      info.width !== info.height;
    const sourceType =
      preview.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    if (
      !swapAxes &&
      (preview.type === 'image/jpeg' || preview.type === 'image/png')
    ) {
      const image =
        direct ??
        new File(
          [preview],
          preview.type === 'image/jpeg' ? 'preview.jpg' : 'preview.png',
          { type: preview.type },
        );
      return { image, sourceType };
    }
    const canvas = new OffscreenCanvas(
      swapAxes ? bitmap.height : bitmap.width,
      swapAxes ? bitmap.width : bitmap.height,
    );
    const context = canvas.getContext('2d');
    if (!context) return;
    if (swapAxes) {
      context.translate(canvas.width / 2, canvas.height / 2);
      context.rotate(info.flip === 5 ? -Math.PI / 2 : Math.PI / 2);
      context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    } else {
      context.drawImage(bitmap, 0, 0);
    }
    const png = await canvas.convertToBlob({ type: 'image/png' });
    return {
      image: new File([png], 'preview.png', { type: png.type }),
      sourceType,
    };
  } finally {
    bitmap.close();
  }
}

export async function matchRawEmbeddedPreview(
  raw: LinearRawImage,
  reference: RawEmbeddedPreview,
) {
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(reference.image);
    return estimateRawPreviewMatch(raw, readBitmapPixels(bitmap, false, 256));
  } catch {
    // A reference failure must never prevent the RAW itself from opening.
    return undefined;
  } finally {
    bitmap?.close();
  }
}
