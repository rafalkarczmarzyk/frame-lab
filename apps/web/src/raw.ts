import { encodePreviewBitmap } from '../../../packages/editor/src/features/photo/embedded-preview-bitmap';
import type LibRaw from 'libraw-wasm';
import type { LibRawSettings } from 'libraw-wasm';
import type { PlatformServices } from '../../../packages/editor/src/lib/platform';
import {
  RawDecoderUnavailableError,
  validateImageSize,
} from '../../../packages/editor/src/features/photo/limits';

async function withRaw<T>(
  bytes: ArrayBuffer,
  settings: LibRawSettings,
  read: (raw: LibRaw) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (!globalThis.isSecureContext)
    throw new RawDecoderUnavailableError(
      'Open FrameLab over HTTPS or at localhost to import RAW photos.',
    );
  if (!globalThis.crossOriginIsolated)
    throw new RawDecoderUnavailableError(
      'RAW import requires cross-origin isolation. Serve FrameLab with the COOP and COEP headers.',
    );
  const cancel = AbortSignal.any(
    signal
      ? [signal, AbortSignal.timeout(120_000)]
      : [AbortSignal.timeout(120_000)],
  );
  cancel.throwIfAborted();
  const { default: Decoder } = await import('libraw-wasm');
  cancel.throwIfAborted();
  const raw = new Decoder();
  const dispose = () => raw.dispose();
  cancel.addEventListener('abort', dispose, { once: true });
  try {
    // The worker transfers the input buffer. Keep the caller's source intact.
    await raw.open(bytes.slice(0), settings);
    const image = await read(raw);
    cancel.throwIfAborted();
    return image;
  } catch (error) {
    cancel.throwIfAborted();
    throw error;
  } finally {
    cancel.removeEventListener('abort', dispose);
    if (!cancel.aborted) raw.dispose();
  }
}

function linear(
  bytes: ArrayBuffer,
  halfSize: boolean,
  signal?: AbortSignal,
  forRoll = false,
) {
  return withRaw(
    bytes,
    {
      halfSize,
      useCameraWb: !forRoll,
      ...(forRoll ? { userMul: [1, 1, 1, 1], adjustMaximumThr: 0 } : {}),
      noAutoBright: true,
      outputColor: 0,
      outputBps: 16,
      gamm: [1, 1],
    },
    async (raw) => {
      const image = await raw.imageData();
      if (!image || image.colors !== 3 || !(image.data instanceof Uint16Array))
        throw Error('LibRaw did not return linear RGB16.');
      const { width, height, data } = image;
      validateImageSize(width, height);
      if (data.length !== width * height * 3)
        throw Error('The decoded RAW image is incomplete.');
      const header = new TextEncoder().encode(
        `P6\n${width} ${height}\n65535\n`,
      );
      const result = new Uint8Array(header.length + data.byteLength);
      result.set(header);
      const samples = new DataView(result.buffer, header.length);
      for (let i = 0; i < data.length; i++) samples.setUint16(i * 2, data[i]!);
      return result.buffer;
    },
    signal,
  );
}

export const webRaw: Pick<
  PlatformServices,
  | 'identifyRaw'
  | 'extractRawPreview'
  | 'decodeRawPhoto'
  | 'decodeRawPhotoLinear'
  | 'decodeRawPhotoLinearFull'
> = {
  identifyRaw: (bytes) =>
    withRaw(bytes, {}, async (raw) => {
      const metadata = await raw.metadata(true);
      if (!metadata) return undefined;
      const rotated = (metadata.flip & 4) !== 0;
      const width = rotated ? metadata.height : metadata.width;
      const height = rotated ? metadata.width : metadata.height;
      validateImageSize(width, height);
      return {
        width,
        height,
        flip: metadata.flip,
        exposure: {
          camera:
            metadata.normalized_model || metadata.camera_model || undefined,
          lens: metadata.lens?.Lens || undefined,
          seconds: metadata.shutter || undefined,
          iso: metadata.iso_speed || undefined,
          aperture: metadata.aperture || undefined,
        },
      };
    }),
  extractRawPreview: (bytes) =>
    withRaw(bytes, {}, async (raw) => {
      const thumbnail = await raw.thumbnailData();
      if (!thumbnail?.data.length) return undefined;
      if (thumbnail.format === 'bitmap') {
        return encodePreviewBitmap(
          thumbnail.data,
          thumbnail.width,
          thumbnail.height,
        );
      }
      return new Blob([Uint8Array.from(thumbnail.data)], {
        type: thumbnail.format === 'jpeg' ? 'image/jpeg' : '',
      });
    }),
  decodeRawPhoto: (bytes) =>
    withRaw(bytes, { useCameraWb: true, outputColor: 1 }, async (raw) => {
      const image = await raw.imageData();
      if (!image || image.colors !== 3 || !(image.data instanceof Uint8Array))
        throw Error('LibRaw did not return an RGB preview.');
      const { width, height, data } = image;
      validateImageSize(width, height);
      if (data.length !== width * height * 3)
        throw Error('The decoded RAW preview is incomplete.');
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d');
      if (!context) throw Error('Could not create a RAW preview.');
      const rgba = context.createImageData(width, height);
      for (
        let input = 0, output = 0;
        input < data.length;
        input += 3, output += 4
      ) {
        rgba.data[output] = data[input]!;
        rgba.data[output + 1] = data[input + 1]!;
        rgba.data[output + 2] = data[input + 2]!;
        rgba.data[output + 3] = 255;
      }
      context.putImageData(rgba, 0, 0);
      return (
        await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.98 })
      ).arrayBuffer();
    }),
  decodeRawPhotoLinear: (bytes, signal, forRoll) =>
    linear(bytes, true, signal, forRoll),
  decodeRawPhotoLinearFull: (bytes, signal, forRoll) =>
    linear(bytes, false, signal, forRoll),
};
