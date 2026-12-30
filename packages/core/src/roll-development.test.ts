import { describe, expect, it } from 'vitest';
import {
  calibrateFilm,
  colorPlus200Candidate,
  colorPlus200EosRpCalibration,
  scanExposureCompensation,
  type ScanSetup,
} from './roll-development';

describe('roll development', () => {
  const reference = colorPlus200EosRpCalibration.reference;

  it('normalizes shutter time for a matching linear RAW setup', () => {
    const scan = {
      ...reference,
      exposure: { ...reference.exposure, seconds: 1 / 200 },
    };
    expect(scanExposureCompensation(reference, scan)).toEqual({
      status: 'applied',
      multiplier: 2,
    });
  });

  it('requires a new calibration if the scanning setup changes', () => {
    const scan = {
      ...reference,
      exposure: { ...reference.exposure, iso: 125 },
    };
    expect(scanExposureCompensation(reference, scan)).toEqual({
      status: 'incompatible',
    });
  });

  it('keeps scan exposure when the source has incomplete EXIF', () => {
    expect(
      scanExposureCompensation(reference, { ...reference, exposure: {} }),
    ).toEqual({ status: 'missing-exif', multiplier: 1 });
  });

  it('samples a raster film base and keeps it specific to raster scans', () => {
    const setup: ScanSetup = {
      input: 'raster',
      decodeMode: 'linear-srgb-raster-v1',
      exposure: {},
    };
    const base = [31_000, 18_000, 9_000];
    const rgb = new Uint16Array(8 * 8 * 3);
    for (let offset = 0; offset < rgb.length; offset += 3) {
      rgb.set(base, offset);
    }
    const calibration = calibrateFilm(
      { rgb, width: 8, height: 8 },
      { x: 0.5, y: 0.5 },
      colorPlus200Candidate,
      setup,
    );
    expect(calibration).toEqual({
      profile: { id: colorPlus200Candidate.id, revision: 1 },
      base,
      reference: setup,
    });
    expect(scanExposureCompensation(setup, setup)).toEqual({
      status: 'raster',
      multiplier: 1,
    });
    expect(scanExposureCompensation(setup, reference)).toEqual({
      status: 'incompatible',
    });
  });
});
