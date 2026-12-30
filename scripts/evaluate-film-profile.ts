import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import {
  calibrateFilm,
  colorPlus200Candidate,
  prepareRollFrame,
  renderRollExport,
} from '../packages/core/src/roll-development';
import { encodeTiff16 } from '../packages/editor/src/features/photo/export-tiff';
import { readLinearPpm } from '../packages/editor/src/features/photo/read-negative-source';

const [libraw, outputDir, sampleX, sampleY, referencePath, ...scanPaths] =
  process.argv.slice(2);
const x = Number(sampleX);
const y = Number(sampleY);
if (
  !libraw ||
  !outputDir ||
  !referencePath ||
  !(x >= 0 && x < 1 && y >= 0 && y < 1)
)
  throw Error(
    'Usage: node evaluate-film-profile.mjs <dcraw_emu> <output-dir> <x> <y> <reference-RAW> [frame-RAW ...]',
  );

function decode(path: string) {
  const source = resolve(path);
  const [tags] = JSON.parse(
    execFileSync(
      'exiftool',
      [
        '-n',
        '-j',
        '-Model',
        '-LensModel',
        '-ExposureTime',
        '-ISO',
        '-FNumber',
        source,
      ],
      { encoding: 'utf8', timeout: 30_000 },
    ),
  ) as {
    Model?: string;
    LensModel?: string;
    ExposureTime?: number;
    ISO?: number;
    FNumber?: number;
  }[];
  if (!tags) throw Error(`Could not read RAW metadata for ${path}.`);
  // Use fixed channel gains and disable LibRaw maximum adjustment.
  const ppm = execFileSync(
    resolve(libraw!),
    ['-4', '-c', '0', '-r', '1', '1', '1', '1', '-o', '0', '-Z', '-', source],
    { maxBuffer: 320_001_024, timeout: 120_000 },
  );
  return {
    ...readLinearPpm(Uint8Array.from(ppm).buffer),
    input: 'raw' as const,
    decodeMode: 'libraw-linear-camera-unity-v1',
    exposure: {
      camera: tags.Model,
      lens: tags.LensModel,
      seconds: tags.ExposureTime,
      iso: tags.ISO,
      aperture: tags.FNumber,
    },
  };
}

const reference = decode(referencePath);
const profile = colorPlus200Candidate;
const calibration = calibrateFilm(reference, { x, y }, profile, reference);
if (!calibration)
  throw Error('Select a uniform, unclipped patch of film base.');
console.log(JSON.stringify({ profile, calibration }));

for (const path of scanPaths.length ? scanPaths : [referencePath]) {
  const scan = path === referencePath ? reference : decode(path);
  const result = prepareRollFrame(scan, profile, calibration);
  console.log(
    JSON.stringify({
      source: path,
      scan: scan.exposure,
      compensation: result.exposure,
    }),
  );
  if (!result.frame) {
    process.exitCode = 1;
    continue;
  }
  const { rgb, width, height } = renderRollExport(result.frame);
  const tiff = await encodeTiff16(rgb, width, height, 'zip');
  await writeFile(
    join(outputDir, `${basename(path)}.tiff`),
    Buffer.from(await tiff.arrayBuffer()),
    {
      flag: 'wx',
    },
  );
}
