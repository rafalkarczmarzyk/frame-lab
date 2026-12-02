const binCount = 128;
const sampleLimit = 100_000;

export function measurePhotoHistogram(
  pixels: Uint8ClampedArray | Uint16Array,
  width: number,
  height: number,
  alpha?: Uint8Array,
) {
  const rgba = pixels instanceof Uint8ClampedArray;
  const channels = rgba ? 4 : 3;
  const maximum = rgba ? 255 : 65_535;
  const bins = [
    new Uint32Array(binCount),
    new Uint32Array(binCount),
    new Uint32Array(binCount),
  ];
  const black = new Uint32Array(3);
  const white = new Uint32Array(3);
  const step = Math.max(
    1,
    Math.ceil(Math.sqrt((width * height) / sampleLimit)),
  );
  let samples = 0;
  for (
    let y = Math.min(height - 1, Math.floor(step / 2));
    y < height;
    y += step
  ) {
    for (
      let x = Math.min(width - 1, Math.floor(step / 2));
      x < width;
      x += step
    ) {
      const pixel = y * width + x;
      const offset = pixel * channels;
      if ((rgba ? pixels[offset + 3] : (alpha?.[pixel] ?? 255)) !== 255)
        continue;
      samples++;
      for (let channel = 0; channel < bins.length; channel++) {
        const histogram = bins[channel]!;
        const value = pixels[offset + channel] ?? 0;
        const bin = Math.floor((value * binCount) / (maximum + 1));
        histogram[bin] = (histogram[bin] ?? 0) + 1;
        if (value === 0) black[channel] = (black[channel] ?? 0) + 1;
        if (value === maximum) white[channel] = (white[channel] ?? 0) + 1;
      }
    }
  }
  return { bins, black, white, samples };
}

export type PhotoHistogram = ReturnType<typeof measurePhotoHistogram>;
export type HistogramMode = 'scan' | 'both';
