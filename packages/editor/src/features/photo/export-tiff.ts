import { analogXmp, type AnalogMetadata } from './analog-export-metadata';

export type TiffCompression = 'none' | 'zip';

/** Encode little-endian RGB TIFF with unsigned 16-bit samples. */
export async function encodeTiff16(
  rgb: Uint16Array,
  width: number,
  height: number,
  compression: TiffCompression,
  metadata?: AnalogMetadata,
) {
  if (rgb.length !== width * height * 3)
    throw Error('The rendered TIFF pixels are incomplete.');
  const xml = analogXmp(metadata);
  const xmp = xml ? new TextEncoder().encode(xml) : undefined;
  const entries = xmp ? 11 : 10;
  const ifdOffset = 8;
  const ifdEnd = ifdOffset + 2 + entries * 12 + 4;
  const bitsOffset = ifdEnd;
  const xmpOffset = bitsOffset + 6;
  const pixelOffset = xmpOffset + (xmp ? xmp.length + (xmp.length % 2) : 0);
  const pixels = new Uint8Array(rgb.length * 2);
  const samples = new DataView(pixels.buffer);
  for (let i = 0; i < rgb.length; i++) samples.setUint16(i * 2, rgb[i]!, true);
  let strip = new Blob([pixels]);
  if (compression === 'zip') {
    strip = await new Response(
      strip.stream().pipeThrough(new CompressionStream('deflate')),
    ).blob();
  }
  const byteCount = strip.size;
  if (pixelOffset + byteCount > 0xffffffff)
    throw Error('This TIFF exceeds the classic TIFF size limit.');
  const bytes = new Uint8Array(pixelOffset);
  const view = new DataView(bytes.buffer);
  bytes[0] = 0x49;
  bytes[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);
  view.setUint16(ifdOffset, entries, true);
  const tags: [number, number, number, number][] = [
    [256, 4, 1, width],
    [257, 4, 1, height],
    [258, 3, 3, bitsOffset],
    [259, 3, 1, compression === 'zip' ? 8 : 1],
    [262, 3, 1, 2],
    [273, 4, 1, pixelOffset],
    [277, 3, 1, 3],
    [278, 4, 1, height],
    [279, 4, 1, byteCount],
    [284, 3, 1, 1],
  ];
  if (xmp) {
    tags.push([700, 1, xmp.length, xmpOffset]);
    bytes.set(xmp, xmpOffset);
  }
  tags.sort(([left], [right]) => left - right);
  for (const [index, [tag, type, count, value]] of tags.entries()) {
    const offset = ifdOffset + 2 + index * 12;
    view.setUint16(offset, tag, true);
    view.setUint16(offset + 2, type, true);
    view.setUint32(offset + 4, count, true);
    if (type === 3 && count === 1) view.setUint16(offset + 8, value, true);
    else view.setUint32(offset + 8, value, true);
  }
  view.setUint32(ifdOffset + 2 + entries * 12, 0, true);
  view.setUint16(bitsOffset, 16, true);
  view.setUint16(bitsOffset + 2, 16, true);
  view.setUint16(bitsOffset + 4, 16, true);
  return new Blob([bytes, strip], { type: 'image/tiff' });
}
