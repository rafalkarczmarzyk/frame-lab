import {
  RawDecoderUnavailableError,
  PhotoLimitError,
  validateFileSize,
  validateImageSize,
} from './limits';
import {
  createPhotoDocument,
  type PhotoDocument,
  type ImageDimensions,
} from '../../../../core/src/document';
import { extractMetadata } from './extract-metadata';
import { imageType, pngDimensions, pngMayHaveTransparency } from './metadata';
import { photoFormats, platform } from '@/lib/platform';

const rawSources = new WeakSet<File>();

export function markRawSource(file: File): void {
  rawSources.add(file);
}

export function isRawSource(file: File): boolean {
  return rawSources.has(file);
}

export interface LoadedPhoto {
  sourceFile: File;
  document: PhotoDocument;
  image: HTMLImageElement;
  previewImage?: ImageBitmap;
  mayHaveTransparency?: boolean;
  embeddedPreview?: boolean;
  embeddedPreviewType?: string;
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
  const decodeRawPhoto = platform().decodeRawPhoto;
  const isRaw = !!decodeRawPhoto && !imageType(new Uint8Array(bytes));
  let displayBytes = bytes;
  if (isRaw) {
    try {
      displayBytes = await decodeRawPhoto(bytes);
    } catch (error) {
      if (error instanceof RawDecoderUnavailableError) throw error;
      throw new Error(
        'This RAW file could not be decoded. It may be damaged or use an unsupported camera or compression mode.',
        {
          cause: error,
        },
      );
    }
  }
  const bytesView = new Uint8Array(displayBytes);
  const mimeType = imageType(bytesView);
  if (!mimeType)
    throw new Error(`Please choose a valid ${photoFormats()} photo.`);
  if (
    !isRaw &&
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
        type: isRaw ? file.type : mimeType,
        lastModified: file.lastModified,
      })
    : file;
  if (isRaw) markRawSource(sourceFile);
  const url = URL.createObjectURL(
    isRaw ? new Blob([displayBytes], { type: mimeType }) : sourceFile,
  );
  try {
    if (mimeType === 'image/png') {
      const dimensions = pngDimensions(bytesView);
      if (!dimensions) throw new Error('The PNG header is invalid.');
      validateImageSize(dimensions.width, dimensions.height);
    }
    const metadata = isRaw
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
