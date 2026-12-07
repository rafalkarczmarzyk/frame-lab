type Rgb = readonly [number, number, number];

export interface LinearRawImage {
  rgb: Uint16Array;
  width: number;
  height: number;
}

export type RawSamplePair = { raw: Rgb; jpeg: Rgb };
export type RawPreviewMatch = { exposure: number };

export interface RawDecoderSettings {
  matchBrightness: boolean;
  baselineExposure: number;
}

export const defaultRawDecoder: RawDecoderSettings = {
  matchBrightness: true,
  baselineExposure: 0,
};

export const rawBaselineRange = { min: -4, max: 4, step: 0.05 };

const gridSize = 24;
const midtoneFloor = 0.015;
const highlightLimit = 0.92;

export function linearLuminance([red, green, blue]: Rgb) {
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function readPatch(image: LinearRawImage, u: number, v: number): Rgb {
  const sums = [0, 0, 0];
  for (const dy of [-1, 0, 1]) {
    const y = Math.floor((v + dy / (gridSize * 4)) * image.height);
    for (const dx of [-1, 0, 1]) {
      const x = Math.floor((u + dx / (gridSize * 4)) * image.width);
      const offset = (y * image.width + x) * 3;
      for (let channel = 0; channel < 3; channel++)
        sums[channel] = sums[channel]! + image.rgb[offset + channel]!;
    }
  }
  const scale = 1 / (9 * 65_535);
  return [sums[0]! * scale, sums[1]! * scale, sums[2]! * scale];
}

function orient(u: number, v: number, turns: number) {
  switch (turns) {
    case 1:
      return [1 - v, u] as const;
    case 2:
      return [1 - u, 1 - v] as const;
    case 3:
      return [v, 1 - u] as const;
    default:
      return [u, v] as const;
  }
}

function correlation(samples: readonly RawSamplePair[]) {
  let x = 0;
  let y = 0;
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (const sample of samples) {
    const raw = Math.log2(Math.max(midtoneFloor, linearLuminance(sample.raw)));
    const jpeg = Math.log2(
      Math.max(midtoneFloor, linearLuminance(sample.jpeg)),
    );
    x += raw;
    y += jpeg;
    xx += raw * raw;
    xy += raw * jpeg;
    yy += jpeg * jpeg;
  }
  const count = samples.length;
  const varianceX = xx - (x * x) / count;
  const varianceY = yy - (y * y) / count;
  if (varianceX < count * 0.04 || varianceY < count * 0.04) return 0;
  return (xy - (x * y) / count) / Math.sqrt(varianceX * varianceY);
}

export function pairedRawSamples(raw: LinearRawImage, jpeg: LinearRawImage) {
  let best: RawSamplePair[] | undefined;
  let bestScore = 0.85;
  for (let turns = 0; turns < 4; turns++) {
    const aspect =
      turns % 2 ? jpeg.height / jpeg.width : jpeg.width / jpeg.height;
    if (Math.abs(Math.log(aspect / (raw.width / raw.height))) > 0.035) continue;
    const pairs: RawSamplePair[] = [];
    // Exclude the outer cell, where JPEG and RAW crop boundaries can differ.
    for (let y = 1; y < gridSize - 1; y++) {
      for (let x = 1; x < gridSize - 1; x++) {
        const u = (x + 0.5) / gridSize;
        const v = (y + 0.5) / gridSize;
        const [jx, jy] = orient(u, v, turns);
        pairs.push({
          raw: readPatch(raw, u, v),
          jpeg: readPatch(jpeg, jx, jy),
        });
      }
    }
    const score = correlation(pairs);
    if (score > bestScore) {
      bestScore = score;
      best = pairs;
    }
  }
  return best;
}

export function median(values: number[]) {
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return (values[mid]! + values[Math.floor((values.length - 1) / 2)]!) / 2;
}

export function estimateRawPreviewMatch(
  raw: LinearRawImage,
  jpeg: LinearRawImage,
): RawPreviewMatch | undefined {
  const pairs = pairedRawSamples(raw, jpeg);
  if (!pairs) return;
  const offsets = pairs.flatMap(({ raw, jpeg }) => {
    const from = linearLuminance(raw);
    const to = linearLuminance(jpeg);
    return from >= midtoneFloor &&
      to >= 0.04 &&
      to <= 0.65 &&
      Math.max(...raw, ...jpeg) < highlightLimit
      ? [Math.log2(to / from)]
      : [];
  });
  if (offsets.length < 24) return;
  const exposure = median(offsets);
  if (
    Math.abs(exposure) > 4 ||
    median(offsets.map((ev) => Math.abs(ev - exposure))) > 0.85
  )
    return;
  return { exposure };
}
