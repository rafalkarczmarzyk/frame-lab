import {
  calibrateFilm,
  measureRollHighlight,
  type FilmCalibration,
  type FilmProfile,
  type ScanSetup,
} from '../../../../core/src/roll-development';
import type { NeutralPoint } from '../../../../core/src/negative-adjustments';
import { readLinearPpm, readRaster } from '../photo/read-negative-source';

type ScanInput = { ppm?: ArrayBuffer; file?: File; scan: ScanSetup };

export type FilmBaseRequest =
  | ({ type: 'load' } & ScanInput)
  | ({
      type: 'measure-highlight';
      profile: FilmProfile;
      calibration: FilmCalibration;
    } & ScanInput)
  | { type: 'sample'; point: NeutralPoint; profile: FilmProfile };

let source:
  | Awaited<ReturnType<typeof readRaster>>
  | ReturnType<typeof readLinearPpm>
  | undefined;
let scan: ScanSetup | undefined;

self.onmessage = async ({ data }: MessageEvent<FilmBaseRequest>) => {
  try {
    if (data.type === 'sample') {
      if (!source || !scan) throw Error('Open a reference scan first.');
      const calibration = calibrateFilm(source, data.point, data.profile, scan);
      if (!calibration)
        throw Error(
          'Select a uniform area of unexposed film with no clipped channels.',
        );
      self.postMessage({ calibration });
      return;
    }
    const decoded = data.ppm
      ? readLinearPpm(data.ppm)
      : data.file
        ? await readRaster(data.file, data.type === 'load')
        : undefined;
    if (!decoded) throw Error('Could not read the scan.');
    if (data.type === 'measure-highlight') {
      self.postMessage({
        highlight: measureRollHighlight(
          { ...decoded, ...data.scan },
          data.profile,
          data.calibration,
        ),
      });
      return;
    }
    source = decoded;
    scan = data.scan;
    const { width, height, rgb } = source;
    const step = Math.max(1, Math.ceil(Math.max(width, height) / 1400));
    const canvas = new OffscreenCanvas(
      Math.ceil(width / step),
      Math.ceil(height / step),
    );
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('Could not show the reference scan.');
    const preview = ctx.createImageData(canvas.width, canvas.height);
    let peak = 1;
    for (let y = 0; y < height; y += step)
      for (let x = 0; x < width; x += step) {
        const i = (y * width + x) * 3;
        peak = Math.max(peak, rgb[i]!, rgb[i + 1]!, rgb[i + 2]!);
      }
    for (let y = 0, j = 0; y < height; y += step)
      for (let x = 0; x < width; x += step, j += 4) {
        const i = (y * width + x) * 3;
        for (let channel = 0; channel < 3; channel++)
          preview.data[j + channel] = 255 * Math.sqrt(rgb[i + channel]! / peak);
        preview.data[j + 3] = 255;
      }
    ctx.putImageData(preview, 0, 0);
    const scale = Math.min(1, 320 / Math.max(canvas.width, canvas.height));
    const thumbnail = new OffscreenCanvas(
      Math.max(1, Math.round(canvas.width * scale)),
      Math.max(1, Math.round(canvas.height * scale)),
    );
    const context = thumbnail.getContext('2d');
    if (!context) throw Error('Could not create the reference thumbnail.');
    context.drawImage(canvas, 0, 0, thumbnail.width, thumbnail.height);
    self.postMessage({
      blob: await canvas.convertToBlob(),
      thumbnail: await thumbnail.convertToBlob({
        type: 'image/jpeg',
        quality: 0.85,
      }),
    });
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error
          ? error.message
          : 'Could not read the film base.',
    });
  }
};
