type Rgb = readonly [number, number, number];

export interface LinearRawImage {
  rgb: Uint16Array;
  width: number;
  height: number;
}

type RawSamplePair = { raw: Rgb; jpeg: Rgb };
type TonePoint = { input: number; output: number };
// Affine transforms of red and blue chroma. Green is solved from luminance.
type ChromaCoefficients = readonly [bias: number, red: number, blue: number];
type ColorMatch = { red: ChromaCoefficients; blue: ChromaCoefficients };
export type RawPreviewMatch = {
  exposure: number;
  contrast?: readonly TonePoint[];
  color?: ColorMatch;
};

export interface RawDecoderSettings {
  matchEmbeddedJpeg: boolean;
  baselineExposure: number;
}

export const defaultRawDecoder: RawDecoderSettings = {
  matchEmbeddedJpeg: true,
  baselineExposure: 0,
};

export const rawBaselineRange = { min: -4, max: 4, step: 0.05 };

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

const identityColor: ColorMatch = { red: [0, 1, 0], blue: [0, 0, 1] };

function evaluateChroma(
  coefficients: ChromaCoefficients,
  red: number,
  blue: number,
) {
  return coefficients[0] + coefficients[1] * red + coefficients[2] * blue;
}

function predictChroma(color: ColorMatch, input: Rgb): Rgb {
  const red = evaluateChroma(color.red, input[0], input[2]);
  const blue = evaluateChroma(color.blue, input[0], input[2]);
  const green = -(0.2126 * red + 0.0722 * blue) / 0.7152;
  const lowest = Math.min(red, green, blue);
  const scale = lowest < -1 ? -1 / lowest : 1;
  return [red * scale, green * scale, blue * scale];
}

function estimateColor(pairs: readonly RawSamplePair[]) {
  const samples = pairs
    .filter(
      ({ raw, jpeg }) =>
        Math.min(...raw, ...jpeg) >= 0.012 &&
        Math.max(...raw, ...jpeg) < highlightLimit,
    )
    .map(({ raw, jpeg }) => ({ input: chroma(raw), target: chroma(jpeg) }));
  const training = samples.filter((_, index) => index % 5 !== 0);
  const validation = samples.filter((_, index) => index % 5 === 0);
  if (training.length < 48 || validation.length < 24) return;
  const neutrals = validation.filter(
    ({ target }) => Math.max(...target.map(Math.abs)) < 0.16,
  );
  const error = (set: typeof samples, color: ColorMatch) =>
    set.reduce((total, { input, target }) => {
      const predicted = predictChroma(color, input);
      return (
        total +
        Math.hypot(
          predicted[0] - target[0],
          predicted[1] - target[1],
          predicted[2] - target[2],
        )
      );
    }, 0) / set.length;

  // Coordinate descent fits a small, regularized chroma transform. Keep the
  // best checkpoint on patches that never contribute to the coefficient fit.
  const red = [...identityColor.red] as [number, number, number];
  const blue = [...identityColor.blue] as [number, number, number];
  const regularization = training.length * 0.045;
  const neutralLimit =
    neutrals.length >= 8 ? error(neutrals, identityColor) + 0.02 : Infinity;
  let best: ColorMatch | undefined;
  let bestError = error(validation, identityColor) * 0.95;
  for (let iteration = 0; iteration < 8; iteration++) {
    for (const [channel, coefficients, prior] of [
      [0, red, identityColor.red],
      [2, blue, identityColor.blue],
    ] as const) {
      for (const component of [0, 1, 2] as const) {
        let residual =
          regularization * (prior[component] - coefficients[component]);
        let energy = regularization;
        for (const { input, target } of training) {
          const feature =
            component === 0 ? 1 : component === 1 ? input[0] : input[2];
          const estimate = evaluateChroma(coefficients, input[0], input[2]);
          residual += feature * (target[channel] - estimate);
          energy += feature * feature;
        }
        const limit = component === 0 ? 0.4 : 0.65;
        coefficients[component] = Math.max(
          prior[component] - limit,
          Math.min(
            prior[component] + limit,
            coefficients[component] + residual / energy,
          ),
        );
      }
    }
    const candidate: ColorMatch = { red: [...red], blue: [...blue] };
    const score = error(validation, candidate);
    if (
      score < bestError &&
      (!neutrals.length || error(neutrals, candidate) <= neutralLimit)
    ) {
      bestError = score;
      best = candidate;
    }
  }
  return best;
}

function refineTone(pairs: readonly RawSamplePair[], initialExposure: number) {
  const validation = pairs
    .filter((_, index) => index % 5 === 0)
    .map(({ raw, jpeg }) => ({
      raw: linearLuminance(raw),
      jpeg: linearLuminance(jpeg),
    }))
    .filter(
      ({ raw, jpeg }) =>
        raw >= midtoneFloor && jpeg >= 0.015 && jpeg < highlightLimit,
    );
  const error = (exposure: number, contrast?: readonly TonePoint[]) => {
    const gain = 2 ** exposure;
    return (
      validation.reduce((sum, { raw, jpeg }) => {
        const input = Math.min(1, raw * gain);
        const output = contrast ? mapTone(contrast, input) : input;
        return sum + Math.abs(Math.log2(Math.max(0.001, output) / jpeg));
      }, 0) / validation.length
    );
  };
  let exposure = initialExposure;
  let contrast = estimateContrast(pairs, exposure);
  if (validation.length < 24) return { exposure, contrast };
  let bestError = error(exposure, contrast);
  for (const step of [0.2, 0.08]) {
    const center = exposure;
    for (const candidate of [center - step, center + step]) {
      if (Math.abs(candidate) > 4) continue;
      const curve = estimateContrast(pairs, candidate);
      const score = error(candidate, curve);
      if (score < bestError) {
        exposure = candidate;
        contrast = curve;
        bestError = score;
      }
    }
  }
  return { exposure, contrast };
}

export function estimateRawPreviewMatch(
  raw: LinearRawImage,
  jpeg: LinearRawImage,
): RawPreviewMatch | undefined {
  const pairs = pairedRawSamples(raw, jpeg);
  if (!pairs) return;
  const offsets = pairs.flatMap(({ raw, jpeg }, index) => {
    if (index % 5 === 0) return [];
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
    ...refineTone(pairs, exposure),
    color: estimateColor(pairs),
  };
}

/** Apply RAW decoder adjustments in linear RGB before analysis and editing. */
export function applyRawDecoder(
  rgb: Uint16Array,
  settings = defaultRawDecoder,
  match?: RawPreviewMatch,
  preserveNegativeChannels = false,
) {
  const activeMatch = settings.matchEmbeddedJpeg ? match : undefined;
  const rawExposure =
    2 ** (settings.baselineExposure + (activeMatch?.exposure ?? 0));
  const rawContrast = prepareRawContrast(activeMatch);
  const rawColor = activeMatch?.color;
  if (rawExposure === 1 && !rawContrast && !rawColor) return rgb;

  const corrected = new Uint16Array(rgb.length);
  const toRgb16 = (value: number) =>
    Math.round(Math.max(0, Math.min(65_535, value)));
  for (let i = 0; i < rgb.length; i += 3) {
    const sourceRed = rgb[i]!;
    const sourceGreen = rgb[i + 1]!;
    const sourceBlue = rgb[i + 2]!;
    const sourceGain =
      rawExposure *
      (rawContrast?.(
        (0.2126 * sourceRed + 0.7152 * sourceGreen + 0.0722 * sourceBlue) /
          65_535,
      ) ?? 1);
    let baseRed = sourceRed * sourceGain;
    let baseGreen = sourceGreen * sourceGain;
    let baseBlue = sourceBlue * sourceGain;
    if (rawColor) {
      const light = 0.2126 * baseRed + 0.7152 * baseGreen + 0.0722 * baseBlue;
      if (light > 0) {
        const redChroma = baseRed / light - 1;
        const blueChroma = baseBlue / light - 1;
        const matchedRed =
          rawColor.red[0] +
          rawColor.red[1] * redChroma +
          rawColor.red[2] * blueChroma;
        const matchedBlue =
          rawColor.blue[0] +
          rawColor.blue[1] * redChroma +
          rawColor.blue[2] * blueChroma;
        const matchedGreen =
          -(0.2126 * matchedRed + 0.0722 * matchedBlue) / 0.7152;
        const lowest = Math.min(matchedRed, matchedGreen, matchedBlue);
        const scale = lowest < -1 ? -1 / lowest : 1;
        const red = light * (1 + matchedRed * scale);
        const green = light * (1 + matchedGreen * scale);
        const blue = light * (1 + matchedBlue * scale);
        // A near-zero channel becomes a very bright highlight after inversion.
        // Limit the chroma change to one stop of attenuation per channel.
        const amount = preserveNegativeChannels
          ? Math.min(
              1,
              negativeChromaLimit(baseRed, red),
              negativeChromaLimit(baseGreen, green),
              negativeChromaLimit(baseBlue, blue),
            )
          : 1;
        baseRed = red + (baseRed - red) * (1 - amount);
        baseGreen = green + (baseGreen - green) * (1 - amount);
        baseBlue = blue + (baseBlue - blue) * (1 - amount);
      }
    }
    corrected[i] = toRgb16(baseRed);
    corrected[i + 1] = toRgb16(baseGreen);
    corrected[i + 2] = toRgb16(baseBlue);
  }
  return corrected;
}

function negativeChromaLimit(source: number, matched: number) {
  const floor = source * 0.5;
  return matched < floor ? floor / (source - matched) : 1;
}
