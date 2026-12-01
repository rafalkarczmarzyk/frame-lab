import { validateFileSize } from './limits';

// Canon's top-level preview UUID and JPEG payload offset. Skip other ISO BMFF
// boxes by size so extracting the preview doesn't scan the RAW image data.
const previewUuid = 'eaf42b5e1c984b88b9fbb7dc406e4d16';

export async function readCr3Preview(file: File): Promise<File | undefined> {
  validateFileSize(file.size);
  for (let offset = 0; offset + 8 <= file.size;) {
    const header = new DataView(
      await file.slice(offset, offset + 20).arrayBuffer(),
    );
    if (header.byteLength < 8) return;
    const size = header.getUint32(0);
    const type = header.getUint32(4);
    const headerSize = size === 1 ? 16 : 8;
    if (header.byteLength < headerSize) return;
    const length =
      size === 1 ? Number(header.getBigUint64(8)) : size || file.size - offset;
    if (length < headerSize || length > file.size - offset) return;
    if (
      offset === 0 &&
      (type !== 0x66747970 ||
        length < headerSize + 4 ||
        header.byteLength < headerSize + 4 ||
        header.getUint32(headerSize) !== 0x63727820)
    )
      return;
    if (type === 0x75756964 && length >= headerSize + 51) {
      const start = offset + headerSize;
      const jpegStart = start + 48;
      const prefix = new Uint8Array(
        await file.slice(start, jpegStart + 3).arrayBuffer(),
      );
      const uuid = Array.from(prefix.subarray(0, 16), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('');
      if (
        uuid === previewUuid &&
        prefix[48] === 0xff &&
        prefix[49] === 0xd8 &&
        prefix[50] === 0xff &&
        length <= 16 * 1024 * 1024
      )
        return new File(
          [file.slice(jpegStart, offset + length)],
          'preview.jpg',
          { type: 'image/jpeg' },
        );
    }
    offset += length;
  }
}
