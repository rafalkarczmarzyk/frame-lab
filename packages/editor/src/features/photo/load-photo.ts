import { PhotoLimitError, validateFileSize, validateImageSize } from './limits';
import {
  createPhotoDocument,
  type PhotoDocument,
  type ImageDimensions,
} from '../../../../core/src/document';
import { extractMetadata } from './extract-metadata';
import { imageType, pngDimensions, pngMayHaveTransparency } from './metadata';
import { photoFormats, platform } from '@/lib/platform';

export interface LoadedPhoto {
  sourceFile: File;
  document: PhotoDocument;
  image: HTMLImageElement;
  previewImage?: ImageBitmap;
  mayHaveTransparency?: boolean;
  embeddedPreview?: boolean;
  rawDimensions?: ImageDimensions;
  dispose: () => void;
}

export async function loadPhoto(
  file: File,
  {
    preview = true,
    snapshotSource = false,
  }: { preview?: boolean; snapshotSource?: boolean } = {},
): Promise<LoadedPhoto> {
  validateFileSize(file.size);
  const bytes = await file.arrayBuffer();
  const extension = file.name.match(/\.([^.]+)$/u)?.[1]?.toLowerCase();
  const isCr3 = extension === 'cr3';
  let displayBytes = bytes;
  if (isCr3) {
    const decodeCr3 = platform().decodeCr3;
    if (!decodeCr3)
      throw new Error('Canon CR3 import is available in FrameLab for macOS.');
    try {
      displayBytes = await decodeCr3(bytes);
    } catch (error) {
      throw new Error('macOS could not decode this Canon CR3 photo.', {
        cause: error,
      });
    }
  }
  const bytesView = new Uint8Array(displayBytes);
  const mimeType = imageType(bytesView);
  if (!mimeType)
    throw new Error(`Please choose a valid ${photoFormats()} photo.`);
  if (
    !isCr3 &&
    ((file.type && file.type !== mimeType) ||
      (extension &&
        !(
          (mimeType === 'image/jpeg' && ['jpg', 'jpeg'].includes(extension)) ||
          (mimeType === 'image/png' && extension === 'png')
        )))
  )
    throw new Error('The photo type does not match its file name or content.');
  // Session imports own their encoded bytes instead of depending on a readable
  // disk-backed File for every later switch/export. Reuse the initial read;
  // wrapping the original File alone would still depend on its backing storage.
  const sourceFile = snapshotSource
    ? new File([bytes], file.name, {
        type: isCr3 ? file.type : mimeType,
        lastModified: file.lastModified,
      })
    : file;
  const url = URL.createObjectURL(
    isCr3 ? new Blob([displayBytes], { type: mimeType }) : sourceFile,
  );
  try {
    if (mimeType === 'image/png') {
      const dimensions = pngDimensions(bytesView);
      if (!dimensions) throw new Error('The PNG header is invalid.');
      validateImageSize(dimensions.width, dimensions.height);
    }
    const metadata = isCr3
      ? await extractMetadata(bytes).catch(() => [])
      : await extractMetadata(bytes);
    const sourceWidth = metadata.find(
      (field) => field.key === 'file:Image Width',
    )?.rawValue;
    const sourceHeight = metadata.find(
      (field) => field.key === 'file:Image Height',
    )?.rawValue;
    if (typeof sourceWidth === 'number' && typeof sourceHeight === 'number')
      validateImageSize(sourceWidth, sourceHeight);
    const image = new Image();
    image.src = url;
    await image.decode();
    validateImageSize(image.naturalWidth, image.naturalHeight);
    // Retain the active original for export and a smaller viewport image.
    let previewImage: ImageBitmap | undefined;
    const previewScale = Math.min(
      1,
      2048 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    if (
      preview &&
      previewScale < 1 &&
      typeof createImageBitmap === 'function'
    ) {
      try {
        previewImage = await createImageBitmap(image, {
          resizeWidth: Math.max(
            1,
            Math.round(image.naturalWidth * previewScale),
          ),
          resizeHeight: Math.max(
            1,
            Math.round(image.naturalHeight * previewScale),
          ),
          resizeQuality: 'high',
        });
      } catch {
        // Browser resize support varies; the decoded original remains usable.
      }
    }
    let disposed = false;
    return {
      sourceFile,
      image,
      previewImage,
      mayHaveTransparency:
        mimeType === 'image/png' && pngMayHaveTransparency(bytesView),
      document: createPhotoDocument({
        name: file.name,
        mimeType,
        byteLength: file.size,
        dimensions: { width: image.naturalWidth, height: image.naturalHeight },
        metadata,
      }),
      dispose: () => {
        if (disposed) return;
        disposed = true;
        image.removeAttribute('src');
        previewImage?.close();
        URL.revokeObjectURL(url);
      },
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    if (error instanceof PhotoLimitError) throw error;
    throw new Error(
      `This photo could not be read. Try another ${photoFormats()} photo.`,
      {
        cause: error,
      },
    );
  }
}
