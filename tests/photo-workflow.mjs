import { expect } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { fileURLToPath, URL } from 'node:url';

const fixture = (name) =>
  fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
export const landscapeName = 'park-preview.jpg';
export const portraitName = 'park-vertical.jpg';
export const landscape = fixture(`negative-scans/${landscapeName}`);
export const portrait = fixture(`negative-scans/${portraitName}`);
const preview = (page, name) =>
  page.getByRole('img', { name: `Photo preview: ${name}`, exact: true });
const viewport = (page) => page.getByLabel('Photo viewport', { exact: true });
const filmStrip = (page) =>
  page.getByRole('region', { name: 'Photo film roll' });
export const frames = (page) =>
  filmStrip(page).getByRole('button', { name: /^Photo \d+:/u });
export const frame = (page, name) =>
  filmStrip(page).getByRole('button', {
    name: new RegExp(
      `^Photo \\d+: ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
      'u',
    ),
  });
export const rollSetup = (page) =>
  page.getByRole('main', { name: 'Roll setup', exact: true });

export async function chooseFiles(page, button, files) {
  const [dialog] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: button, exact: true }).click(),
  ]);
  await dialog.setFiles(files);
}

export async function openWebStart(page) {
  // Use Chromium's file inputs so Playwright can supply local fixture paths.
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'showOpenFilePicker', {
      value: undefined,
    });
  });
  await page.goto('/');
}

async function solidPng(page, name, color) {
  const png = await page.locator('html').evaluate((root, fill) => {
    const canvas = root.ownerDocument.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d');
    context.fillStyle = fill;
    context.fillRect(0, 0, 64, 64);
    return canvas.toDataURL('image/png').split(',')[1];
  }, color);
  return {
    name,
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  };
}

export async function calibrateRoll(page, referencePath) {
  const setup = rollSetup(page);
  await setup
    .getByRole('combobox', { name: 'Film profile', exact: true })
    .click();
  await page.getByRole('option', { name: /ColorPlus 200/u }).click();
  const filmBase = setup.getByRole('combobox', {
    name: 'Film base',
    exact: true,
  });
  await expect(filmBase).toHaveText('Default');
  await filmBase.click();
  await page.getByRole('option', { name: 'Custom', exact: true }).click();
  await chooseFiles(
    page,
    'Open reference scan…',
    referencePath ?? (await solidPng(page, 'reference.png', '#dba972')),
  );
  await page
    .getByRole('button', { name: 'Select unexposed film patch', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Apply to roll', exact: true })
    .click();
  await expect(
    setup.getByRole('button', { name: 'Resample film base', exact: true }),
  ).toBeVisible();
}

export async function createRoll(page, files, { name, referencePath } = {}) {
  await page.getByRole('button', { name: 'Create roll', exact: true }).click();
  await chooseFiles(page, 'Add scans', files);
  if (name)
    await rollSetup(page).getByLabel('Roll name', { exact: true }).fill(name);
  await calibrateRoll(page, referencePath);
}

export async function openScanRoll(page, files, options) {
  await createRoll(page, files, options);
  await rollSetup(page)
    .getByRole('button', { name: 'Open roll', exact: true })
    .click();
  await expect(filmStrip(page)).toBeVisible();
}

export async function readyFrame(page, name) {
  await expect(frame(page, name)).toHaveAttribute('aria-pressed', 'true');
  await expect(preview(page, name)).toBeVisible();
  await expect(
    page.getByRole('button', { name: /^Export (JPG|PNG|TIFF)$/u }),
  ).toBeEnabled();
}

export async function discardRoll(page) {
  await page.getByRole('button', { name: 'Close roll', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Close roll?' })
    .getByRole('button', { name: 'Discard changes', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Create roll', exact: true }),
  ).toBeVisible();
}

export const rawScan = fixture('synthetic-cfa.dng');

export async function prepareRawExport(page, scanPath = rawScan) {
  const name = 'synthetic-cfa.dng';
  await openScanRoll(page, scanPath, {
    referencePath: fixture('synthetic-film-base.dng'),
  });
  await readyFrame(page, name);
  const rotate = page.getByRole('button', { name: 'Rotate left 90°' });
  if (!(await rotate.isVisible()))
    await page.locator('details[data-section="orientation"] > summary').click();
  await rotate.click();
  return tiffExportButton(page);
}

export async function tiffExportButton(page) {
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
  await expect(filmStrip(page)).toHaveCount(0);
  await openScanRoll(page, landscape);
  await readyFrame(page, landscapeName);

  await chooseFiles(page, 'Add scans', landscape);
  await expect(
    viewport(page)
      .getByRole('status')
      .filter({ hasText: `${landscapeName} is already open.` }),
  ).toBeVisible();
  await expect(frame(page, landscapeName)).toHaveCount(1);

  await chooseFiles(page, 'Add scans', [
    portrait,
    fixture('negative-scans/park-detail.jpg'),
  ]);
  await expect(frames(page)).toHaveCount(3);
  await readyFrame(page, portraitName);
  const png = await solidPng(page, 'frame.png', '#79894a');
  await chooseFiles(page, 'Add scans', png);
  await readyFrame(page, png.name);
  await expect(frames(page)).toHaveCount(4);

  await frame(page, landscapeName).click();
  await readyFrame(page, landscapeName);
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
  await readyFrame(page, portraitName);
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
