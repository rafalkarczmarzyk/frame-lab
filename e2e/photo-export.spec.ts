import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { prepareRawExport, verifyRawTiff } from '../tests/photo-workflow.mjs';

function readTiff(file: Buffer) {
  expect(file.toString('ascii', 0, 2)).toBe('II');
  expect(file.readUInt16LE(2)).toBe(42);
  const ifd = file.readUInt32LE(4);
  const tags = new Map<number, { count: number; value: number }>();
  for (let index = 0; index < file.readUInt16LE(ifd); index++) {
    const entry = ifd + 2 + index * 12;
    tags.set(file.readUInt16LE(entry), {
      count: file.readUInt32LE(entry + 4),
      value: file.readUInt32LE(entry + 8),
    });
  }
  expect([...tags.keys()]).toEqual([...tags.keys()].sort((a, b) => a - b));
  const tag = (id: number) => {
    const entry = tags.get(id);
    if (!entry) throw Error(`Missing TIFF tag ${id}`);
    return entry.value;
  };
  const width = tag(256);
  const height = tag(257);
  const bits = [0, 2, 4].map((offset) => file.readUInt16LE(tag(258) + offset));
  expect(bits).toEqual([16, 16, 16]);
  expect(tag(259)).toBe(8); // FrameLab's ZIP (Deflate) setting.
  expect(tag(262)).toBe(2); // RGB.
  expect(tag(277)).toBe(3);
  const strip = file.subarray(tag(273), tag(273) + tag(279));
  const pixels = inflateSync(strip, { maxOutputLength: width * height * 6 });
  expect(pixels.length).toBe(width * height * 6);
  const xmp = tags.get(700);
  return {
    width,
    height,
    pixels,
    xmp: xmp ? file.toString('utf8', xmp.value, xmp.value + xmp.count) : '',
  };
}

async function exportPreview(page: Page, tiff: ReturnType<typeof readTiff>) {
  // Sample an overview from the downloaded 16-bit RGB data for image diffs.
  const width = 480;
  const height = Math.round((tiff.height * width) / tiff.width);
  const rgba = Buffer.alloc(width * height * 4, 255);
  for (let y = 0; y < height; y++) {
    const sourceY = Math.floor(((y + 0.5) * tiff.height) / height);
    for (let x = 0; x < width; x++) {
      const sourceX = Math.floor(((x + 0.5) * tiff.width) / width);
      const source = (sourceY * tiff.width + sourceX) * 6;
      const target = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        rgba[target + channel] = Math.round(
          tiff.pixels.readUInt16LE(source + channel * 2) / 257,
        );
      }
    }
  }
  const png = await page.evaluate(
    ({ width, height, rgba }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const bytes = Uint8ClampedArray.from(atob(rgba), (byte) =>
        byte.charCodeAt(0),
      );
      canvas
        .getContext('2d')!
        .putImageData(new ImageData(bytes, width, height), 0, 0);
      return canvas.toDataURL('image/png').split(',')[1]!;
    },
    { width, height, rgba: rgba.toString('base64') },
  );
  return Buffer.from(png, 'base64');
}

function readZip(file: Buffer) {
  const output = new Map<string, Buffer>();
  let offset = 0;
  while (file.readUInt32LE(offset) === 0x04034b50) {
    const size = file.readUInt32LE(offset + 18);
    const nameStart = offset + 30;
    const nameEnd = nameStart + file.readUInt16LE(offset + 26);
    const dataStart = nameEnd + file.readUInt16LE(offset + 28);
    output.set(
      file.toString('utf8', nameStart, nameEnd),
      file.subarray(dataStart, dataStart + size),
    );
    offset = dataStart + size;
  }
  expect(file.readUInt32LE(offset)).toBe(0x02014b50);
  return output;
}

test('decodes a RAW without an embedded preview and saves a rotated 16-bit TIFF', async ({
  page,
}) => {
  await page.goto('/');
  const exportButton = await prepareRawExport(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    exportButton.click(),
  ]);
  verifyRawTiff(await readFile(await download.path()));
});

const scans = ['park.cr3', 'avenue.cr3'].map((name) =>
  fileURLToPath(
    new URL(`../tests/fixtures/negative-scans/${name}`, import.meta.url),
  ),
);

test('develops a roll, reopens saved edits and exports the positives', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const roll = page.getByRole('region', { name: 'Photo film roll' });
  const park = roll.getByRole('button', { name: 'Photo 1: park.cr3' });
  const avenue = roll.getByRole('button', { name: 'Photo 2: avenue.cr3' });
  const conversion = page.getByRole('switch', {
    name: 'Negative Conversion enabled',
  });
  const exposure = page.getByRole('slider', { name: 'Exposure', exact: true });
  const setAdjustment = async (label: string, value: string) => {
    const field = page.getByRole('spinbutton', {
      name: `${label} value`,
      exact: true,
    });
    await field.fill(value);
    await field.press('Tab');
  };
  const ready = () =>
    expect(page.locator('main[aria-busy]')).toHaveAttribute(
      'aria-busy',
      'false',
    );
  const selectFrame = async (frame: typeof park, name: string) => {
    await frame.click();
    await expect(frame).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.getByRole('img', { name: `Photo preview: ${name}`, exact: true }),
    ).toBeVisible();
    await ready();
  };
  const importRoll = async () => {
    await page.getByLabel('Choose photos').setInputFiles(scans);
    await expect(
      roll.getByRole('button', { name: /^Photo \d+:/u }),
    ).toHaveCount(2);
    await expect(park).toHaveAttribute('aria-pressed', 'true');
    await ready();
  };
  const applyCrop = async (ratio: string) => {
    await page.getByLabel('Crop aspect ratio').click();
    await page.getByRole('option', { name: ratio, exact: true }).click();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  };
  const parkThumbnail = park.locator('img');
  const parkRatio = () =>
    parkThumbnail.evaluate(
      (image: HTMLImageElement) => image.naturalWidth / image.naturalHeight,
    );

  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Drop photos here' }),
  ).toBeVisible();
  await importRoll();
  await expect(conversion).not.toBeChecked();
  await expect.poll(parkRatio).toBeGreaterThan(1.2);
  const scanThumbnail = (await parkThumbnail.getAttribute('src'))!;
  await conversion.click();
  await expect(conversion).toBeChecked();
  await expect(parkThumbnail).not.toHaveAttribute('src', scanThumbnail);

  await applyCrop('1:1');
  await expect.poll(parkRatio).toBeCloseTo(1);
  const croppedThumbnail = (await parkThumbnail.getAttribute('src'))!;
  const parkExposure = '1.25';
  await setAdjustment('Shadows', '35');
  await setAdjustment('Exposure', parkExposure);
  await expect(exposure).toHaveAttribute('aria-valuenow', parkExposure);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(exposure).toHaveAttribute('aria-valuenow', '0');
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(exposure).toHaveAttribute('aria-valuenow', parkExposure);
  await expect(parkThumbnail).not.toHaveAttribute('src', croppedThumbnail);
  await expect.poll(parkRatio).toBeCloseTo(1);

  await page.locator('details[data-section="metadata"] > summary').click();
  await page.getByRole('switch', { name: 'Metadata enabled' }).click();
  const camera = page.getByRole('combobox', { name: 'Camera' });
  await camera.fill('FrameLab Test Camera');
  await camera.press('Tab');

  await selectFrame(avenue, 'avenue.cr3');
  await expect(conversion).not.toBeChecked();
  await expect(exposure).toHaveAttribute('aria-valuenow', '0');
  await conversion.click();
  const avenueExposure = '-0.35';
  await setAdjustment('Exposure', avenueExposure);
  await expect(exposure).toHaveAttribute('aria-valuenow', avenueExposure);
  await applyCrop('4:3');

  await selectFrame(park, 'park.cr3');
  await expect(exposure).toHaveAttribute('aria-valuenow', parkExposure);
  await expect.poll(parkRatio).toBeCloseTo(1);
  await expect(park).toHaveAccessibleDescription(/Unsaved changes/);
  await expect(avenue).toHaveAccessibleDescription(/Unsaved changes/);
  await page.getByRole('button', { name: 'Photo edit actions' }).click();
  await page.getByRole('menuitem', { name: 'Save all edits' }).click();
  await expect(park).toHaveAccessibleDescription('Saved edits');
  await expect(avenue).toHaveAccessibleDescription('Saved edits');

  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Drop photos here' }),
  ).toBeVisible();
  await importRoll();
  await expect(park).toHaveAccessibleDescription('Saved edits');
  await expect(conversion).toBeChecked();
  await expect(exposure).toHaveAttribute('aria-valuenow', parkExposure);
  await expect.poll(parkRatio).toBeCloseTo(1);
  await selectFrame(avenue, 'avenue.cr3');
  await expect(avenue).toHaveAccessibleDescription('Saved edits');
  await expect(conversion).toBeChecked();
  await expect(exposure).toHaveAttribute('aria-valuenow', avenueExposure);
  await selectFrame(park, 'park.cr3');

  const format = page.getByRole('radio', { name: 'TIFF 16-bit' });
  if (!(await format.isVisible())) {
    await page.locator('details[data-section="export"] > summary').click();
  }
  await format.click();
  const [single] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export TIFF', exact: true }).click(),
  ]);
  expect(single.suggestedFilename()).toBe('park-positive.tif');
  const tiff = readTiff(await readFile(await single.path()));
  // LibRaw decodes a taller RAW raster than the embedded 6000 × 4000 preview.
  expect(tiff).toMatchObject({ width: 4024, height: 4024 });
  expect(tiff.xmp).toContain('FrameLab Test Camera');
  const preview = await exportPreview(page, tiff);
  await test.info().attach('exported park overview', {
    body: preview,
    contentType: 'image/png',
  });

  await page
    .getByRole('button', { name: 'Export actions', exact: true })
    .click();
  const [archive] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Export all' }).click(),
  ]);
  const entries = readZip(await readFile(await archive.path()));
  expect([...entries.keys()]).toEqual([
    'park-positive.tif',
    'avenue-positive.tif',
  ]);
  const archivedPark = readTiff(entries.get('park-positive.tif')!);
  expect(archivedPark).toMatchObject({
    width: tiff.width,
    height: tiff.height,
    xmp: tiff.xmp,
  });
  expect(archivedPark.pixels.equals(tiff.pixels)).toBe(true);
  expect(readTiff(entries.get('avenue-positive.tif')!)).toMatchObject({
    width: 5365,
    height: 4024,
    xmp: '',
  });
  expect(preview).toMatchSnapshot('park-export.png');
});
