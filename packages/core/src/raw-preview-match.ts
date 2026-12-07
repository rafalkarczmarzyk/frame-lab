type Rgb = readonly [number, number, number];

export interface LinearRawImage {
  rgb: Uint16Array;
  width: number;
  height: number;
}

type RawSamplePair = { raw: Rgb; jpeg: Rgb };
type TonePoint = { input: number; output: number };
type ColorMatch = { redGain: number; blueGain: number; saturation: number };
export type RawPreviewMatch = {
  exposure: number;
  contrast?: readonly TonePoint[];
  color?: ColorMatch;
};

export interface RawDecoderSettings {
  matchEmbeddedJpeg: boolean;
  matchBrightness: boolean;
  matchContrast: boolean;
  matchColor: boolean;
  baselineExposure: number;
}

export const defaultRawDecoder: RawDecoderSettings = {
  matchEmbeddedJpeg: true,
  matchBrightness: true,
  matchContrast: false,
  matchColor: false,
  baselineExposure: 0,
};

export const rawBaselineRange = { min: -4, max: 4, step: 0.05 };

export function usesRawJpegReference(settings: RawDecoderSettings) {
  return (
    settings.matchEmbeddedJpeg &&
    (settings.matchBrightness || settings.matchContrast || settings.matchColor)
  );
}

const gridSize = 24;
const midtoneFloor = 0.015;
const highlightLimit = 0.92;

function linearLuminance([red, green, blue]: Rgb) {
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

function pairedRawSamples(raw: LinearRawImage, jpeg: LinearRawImage) {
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

function median(values: number[]) {
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return (values[mid]! + values[Math.floor((values.length - 1) / 2)]!) / 2;
}

function mapTone(points: readonly TonePoint[], light: number) {
  if (light <= 0 || light >= 1) return light;
  const right = points.findIndex(({ input }) => input >= light);
  const a = points[right - 1]!;
  const b = points[right]!;
  const fraction = (light - a.input) / (b.input - a.input);
  return a.output + fraction * (b.output - a.output);
}

function estimateContrast(pairs: readonly RawSamplePair[], exposure: number) {
  const scale = 2 ** exposure;
  const bins: TonePoint[][] = Array.from({ length: 10 }, () => []);
  const validation: TonePoint[] = [];
  for (const [index, pair] of pairs.entries()) {
    const input = linearLuminance(pair.raw) * scale;
    const output = linearLuminance(pair.jpeg);
    if (
      input < 0.008 ||
      input > 0.95 ||
      output < 0.004 ||
      Math.max(...pair.raw, ...pair.jpeg) >= highlightLimit
    )
      continue;
    const sample = { input, output };
    if (index % 5 === 0) validation.push(sample);
    else bins[Math.floor(input * bins.length)]!.push(sample);
  }

  const points: TonePoint[] = [{ input: 0, output: 0 }];
  for (const bin of bins) {
    if (bin.length < 8) continue;
    const input = median(bin.map((sample) => sample.input));
    const output = median(bin.map((sample) => sample.output));
    points.push({
      input,
      output: Math.max(
        points.at(-1)!.output,
        input * 0.55,
        Math.min(output, input * 1.8, 0.98),
      ),
    });
  }
  if (points.length < 4 || validation.length < 24) return;
  points.push({ input: 1, output: 1 });
  const loss = (sample: TonePoint, corrected: number) =>
    Math.abs(Math.log2(corrected / sample.output));
  const baseline = median(
    validation.map((sample) => loss(sample, sample.input)),
  );
  const fitted = median(
    validation.map((sample) => loss(sample, mapTone(points, sample.input))),
  );
  return fitted < baseline * 0.9 ? points : undefined;
}

export function prepareRawContrast(match: RawPreviewMatch | undefined) {
  if (!match?.contrast) return undefined;
  const points = match.contrast;
  const size = 1024;
  const scale = 2 ** match.exposure;
  const table = Float64Array.from({ length: size + 1 }, (_, index) => {
    const light = index / size;
    return index === 0 ? 1 : mapTone(points, light) / light;
  });
  return (sourceLight: number) =>
    table[Math.min(size, Math.round(sourceLight * scale * size))] ?? 1;
}

function chroma(rgb: Rgb): Rgb {
  const light = linearLuminance(rgb);
  return [rgb[0] / light - 1, rgb[1] / light - 1, rgb[2] / light - 1];
}

function withColorGains(raw: Rgb, redGain: number, blueGain: number): Rgb {
  return [raw[0] * redGain, raw[1], raw[2] * blueGain];
}

function estimateColor(pairs: readonly RawSamplePair[]) {
  const eligible = pairs.filter(
    ({ raw, jpeg }) =>
      Math.min(...raw, ...jpeg) >= 0.012 &&
      Math.max(...raw, ...jpeg) < highlightLimit,
  );
  const training = eligible.filter((_, index) => index % 5 !== 0);
  const validation = eligible.filter((_, index) => index % 5 === 0);
  if (training.length < 48 || validation.length < 24) return;
  const neutral = ({ jpeg }: RawSamplePair) =>
    Math.max(...chroma(jpeg).map(Math.abs)) < 0.16;
  const neutralTraining = training.filter(neutral);
  const calibration = neutralTraining.length >= 16 ? neutralTraining : training;
  const gain = (channel: 0 | 2) => {
    const shift = median(
      calibration.map(({ raw, jpeg }) =>
        Math.log2(jpeg[channel] / jpeg[1] / (raw[channel] / raw[1])),
      ),
    );
    return 2 ** Math.max(-0.65, Math.min(0.65, shift));
  };

  function candidate(redGain: number, blueGain: number): ColorMatch {
    const ratios = training.flatMap(({ raw, jpeg }) => {
      const from = chroma(withColorGains(raw, redGain, blueGain));
      const to = chroma(jpeg);
      const energy = from.reduce((sum, channel) => sum + channel ** 2, 0);
      if (energy < 0.035) return [];
      const projection = from.reduce(
        (sum, channel, index) => sum + channel * to[index]!,
        0,
      );
      return projection > 0 ? [projection / energy] : [];
    });
    const saturation =
      ratios.length >= 24 ? Math.max(0.65, Math.min(1.45, median(ratios))) : 1;
    return { redGain, blueGain, saturation };
  }

  const loss = (samples: RawSamplePair[], correction: ColorMatch) =>
    median(
      samples.map(({ raw, jpeg }) => {
        const from = chroma(
          withColorGains(raw, correction.redGain, correction.blueGain),
        );
        const to = chroma(jpeg);
        return from.reduce(
          (sum, channel, index) =>
            sum + Math.abs(channel * correction.saturation - to[index]!),
          0,
        );
      }),
    );
  const identity = { redGain: 1, blueGain: 1, saturation: 1 };
  const neutralValidation = validation.filter(neutral);
  const neutralBaseline =
    neutralValidation.length >= 8
      ? loss(neutralValidation, identity)
      : undefined;
  let bestLoss = loss(validation, identity) * 0.9;
  let best: ColorMatch | undefined;
  const redGain = gain(0);
  const blueGain = gain(2);
  for (const match of [
    candidate(1, 1),
    { redGain, blueGain, saturation: 1 },
    candidate(redGain, blueGain),
  ]) {
    if (
      neutralBaseline !== undefined &&
      loss(neutralValidation, match) > neutralBaseline + 0.015
    )
      continue;
    const error = loss(validation, match);
    if (error < bestLoss) {
      bestLoss = error;
      best = match;
    }
  }
  return best;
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
  return {
    exposure,
    contrast: estimateContrast(pairs, exposure),
    color: estimateColor(pairs),
  };
}
