import { validateImageSize } from './limits';

export function encodePreviewBitmap(
  data: Uint8Array,
  width: number,
  height: number,
) {
  validateImageSize(width, height);
  const channels = data.length / (width * height);
  if (channels !== 1 && channels !== 3 && channels !== 4)
    throw Error('The embedded preview bitmap is incomplete.');
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw Error('Could not read the embedded preview.');
  const image = context.createImageData(width, height);
  for (
    let input = 0, output = 0;
    input < data.length;
    input += channels, output += 4
  ) {
    image.data[output] = data[input]!;
    image.data[output + 1] = data[input + (channels === 1 ? 0 : 1)]!;
    image.data[output + 2] = data[input + (channels === 1 ? 0 : 2)]!;
    image.data[output + 3] = channels === 4 ? data[input + 3]! : 255;
  }
  context.putImageData(image, 0, 0);
  return canvas.convertToBlob({ type: 'image/png' });
}
