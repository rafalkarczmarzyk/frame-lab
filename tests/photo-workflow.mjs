import { expect } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { fileURLToPath, URL } from 'node:url';

const fixture = (name) =>
  fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
export const landscapeName = 'park-preview.jpg';
export const portraitName = 'park-vertical.jpg';
export const landscape = fixture(`negative-scans/${landscapeName}`);
export const portrait = fixture(`negative-scans/${portraitName}`);
export const png = {
  name: 'frame.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==',
    'base64',
  ),
};

export const pickerLabel = 'Choose photos';
export const preview = (page, name) =>
  page.getByRole('img', { name: `Photo preview: ${name}`, exact: true });
export const viewport = (page) =>
  page.getByLabel('Photo viewport', { exact: true });
export const frame = (page, name) =>
  page.getByRole('button', { name: new RegExp(`^Photo \\d+: ${name}$`) });

export async function choosePhotos(page, files) {
  const [dialog] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Add photos', exact: true }).click(),
  ]);
  expect(dialog.isMultiple()).toBe(true);
  await dialog.setFiles(files);
}

export async function prepareRawExport(page) {
  const name = 'synthetic-cfa.dng';
  await page.getByLabel(pickerLabel).setInputFiles(fixture(name));
  await expect(preview(page, name)).toBeVisible();
  const rotate = page.getByRole('button', { name: 'Rotate left 90°' });
  if (!(await rotate.isVisible()))
    await page.locator('details[data-section="orientation"] > summary').click();
  await rotate.click();
  const format = page.getByRole('radio', { name: 'TIFF 16-bit' });
  if (!(await format.isVisible()))
    await page.locator('details[data-section="export"] > summary').click();
  await format.click();
  const button = page.getByRole('button', { name: 'Export TIFF', exact: true });
  await expect(button).toBeEnabled();
  return button;
}

export function verifyRawTiff(bytes) {
  expect(bytes.toString('ascii', 0, 2)).toBe('II');
  expect(bytes.readUInt16LE(2)).toBe(42);
  const directory = bytes.readUInt32LE(4);
  const tags = new Map();
  for (let index = 0; index < bytes.readUInt16LE(directory); index++) {
    const entry = directory + 2 + index * 12;
    tags.set(bytes.readUInt16LE(entry), bytes.readUInt32LE(entry + 8));
  }
  // The source is 128 × 96, with no embedded preview.
  expect(tags.get(256)).toBe(96);
  expect(tags.get(257)).toBe(128);
  const bits = tags.get(258);
  expect([0, 2, 4].map((offset) => bytes.readUInt16LE(bits + offset))).toEqual([
    16, 16, 16,
  ]);
}

export async function checkPhotoWorkflow(
  page,
  resize,
  { dispatchZoomKey = false } = {},
) {
  const exportAction = page.getByRole('button', {
    name: 'Export JPG',
    exact: true,
  });
  await expect(exportAction).toBeDisabled();
  const roll = page.getByRole('region', { name: 'Photo film roll' });
  await expect(roll).toHaveCount(0);
  await choosePhotos(page, landscape);
  await expect(preview(page, landscapeName)).toBeVisible();
  await expect(roll).toBeVisible();
  await expect(frame(page, landscapeName)).toBeVisible();

  await choosePhotos(page, landscape);
  await expect(
    viewport(page)
      .getByRole('status')
      .filter({ hasText: `${landscapeName} is already open.` }),
  ).toBeVisible();
  await expect(frame(page, landscapeName)).toHaveCount(1);

  await choosePhotos(page, [
    portrait,
    fixture('negative-scans/park-detail.jpg'),
  ]);
  await expect(page.getByRole('button', { name: /^Photo \d+:/u })).toHaveCount(
    3,
  );
  await expect(preview(page, portraitName)).toBeVisible();
  await choosePhotos(page, png);
  await expect(preview(page, png.name)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Photo \d+:/u })).toHaveCount(
    4,
  );

  await frame(page, landscapeName).click();
  await expect(preview(page, landscapeName)).toBeVisible();
  const canvas = viewport(page);
  await expect(canvas).toHaveAttribute('data-view-mode', 'fit');
  await page.getByRole('button', { name: '100%', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-view-scale', '1');
  const before = Number(await canvas.getAttribute('data-view-x'));
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Photo viewport is hidden');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(
    box.x + box.width / 2 + 95,
    box.y + box.height / 2 + 40,
  );
  await page.mouse.up({ button: 'middle' });
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-view-x')))
    .toBeGreaterThan(before);
  const panned = await canvas.getAttribute('data-view-x');
  await frame(page, portraitName).click();
  await expect(canvas).toHaveAttribute('data-view-mode', 'fit');
  await expect(preview(page, portraitName)).toBeVisible();
  await frame(page, landscapeName).click();
  await expect(canvas).toHaveAttribute('data-view-scale', '1');
  await expect(canvas).toHaveAttribute('data-view-x', panned);

  const zoom = page.getByRole('slider', { name: 'Toolbar zoom', exact: true });
  if (dispatchZoomKey) {
    await zoom.dispatchEvent('keydown', { key: 'ArrowRight' });
  } else {
    await zoom.press('ArrowRight');
  }
  await expect(canvas).toHaveAttribute('data-view-scale', '1.01');
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-view-mode', 'fit');
  const fitScale = Number(await canvas.getAttribute('data-view-scale'));
  await resize();
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-view-scale')))
    .toBeLessThan(fitScale);
  await expect(canvas).toHaveAttribute('data-view-mode', 'fit');
  await expect(exportAction).toBeEnabled();
}
