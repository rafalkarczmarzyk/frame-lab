import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { prepareRawExport, verifyRawTiff } from '../tests/photo-workflow.mjs';

function readTiff(file: Buffer) {
  expect(file.toString('ascii', 0, 2)).toBe('II');
  expect(file.readUInt16LE(2)).toBe(42);
  const ifd = file.readUInt32LE(4);
  const tags = new Map<number, number>();
  for (let index = 0; index < file.readUInt16LE(ifd); index++) {
    const entry = ifd + 2 + index * 12;
    tags.set(file.readUInt16LE(entry), file.readUInt32LE(entry + 8));
  }
  expect([...tags.keys()]).toEqual([...tags.keys()].sort((a, b) => a - b));
  const bits = tags.get(258)!;
  return {
    width: tags.get(256),
    height: tags.get(257),
    bits: [0, 2, 4].map((offset) => file.readUInt16LE(bits + offset)),
    xmp: tags.has(700)
      ? file.toString('utf8', tags.get(700), tags.get(273))
      : '',
  };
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

test('exports a cropped 16-bit TIFF and preserves individual frame settings in ZIP', async ({
  page,
}) => {
  await page.goto('/');
  const scans = await page.evaluate(() =>
    [
      [120, 80],
      [160, 100],
    ].map(([width, height]) => {
      const canvas = document.createElement('canvas');
      canvas.width = width!;
      canvas.height = height!;
      const colors = canvas.getContext('2d')!;
      colors.fillStyle = '#b6724d';
      colors.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png').split(',')[1]!;
    }),
  );
  await page.getByLabel('Choose photos').setInputFiles(
    scans.map((data, index) => ({
      name: `frame-${index + 1}.png`,
      mimeType: 'image/png',
      buffer: Buffer.from(data, 'base64'),
    })),
  );
  await page.locator('details[data-section="crop"] > summary').click();
  await page.getByLabel('Crop aspect ratio').click();
  await page.getByRole('option', { name: '1:1', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.locator('details[data-section="metadata"] > summary').click();
  await page.getByRole('switch', { name: 'Override metadata' }).click();
  await page
    .getByRole('combobox', { name: 'Camera' })
    .fill('FrameLab Test Camera');
  await page.getByRole('combobox', { name: 'Camera' }).press('Tab');
  const format = page.getByRole('radio', { name: 'TIFF 16-bit' });
  if (!(await format.isVisible()))
    await page.locator('details[data-section="export"] > summary').click();
  await format.click();
  const [single] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export TIFF', exact: true }).click(),
  ]);
  const expected = { width: 80, height: 80, bits: [16, 16, 16] };
  const tiff = readTiff(await readFile(await single.path()));
  expect(tiff).toMatchObject(expected);
  expect(tiff.xmp).toContain('FrameLab Test Camera');

  await page.getByRole('button', { name: 'Photo 2: frame-2.png' }).click();
  const rotate = page.getByRole('button', { name: 'Rotate left 90°' });
  if (!(await rotate.isVisible()))
    await page.locator('details[data-section="orientation"] > summary').click();
  await rotate.click();
  await page
    .getByRole('button', { name: 'Export actions', exact: true })
    .click();
  const [archive] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Export all' }).click(),
  ]);
  const entries = readZip(await readFile(await archive.path()));
  expect([...entries.keys()]).toEqual([
    'frame-1-positive.tif',
    'frame-2-positive.tif',
  ]);
  expect(readTiff(entries.get('frame-1-positive.tif')!)).toEqual(tiff);
  expect(readTiff(entries.get('frame-2-positive.tif')!)).toEqual({
    width: 100,
    height: 160,
    bits: [16, 16, 16],
    xmp: '',
  });
});
