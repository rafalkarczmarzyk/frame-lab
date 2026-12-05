import { expect, test } from '@playwright/test';
import { basename } from 'node:path';
import { wildlifeFixture, portraitFixture, macroFixture } from '../fixtures.js';
import { openPhotos, shot } from './helpers.js';
import { preview } from './photo-fixtures.js';

const landscape = wildlifeFixture.path;
const portrait = portraitFixture.path;
const macro = macroFixture.path;
const landscapeName = basename(landscape);
const portraitName = basename(portrait);

test('empty workspace', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Drop photos here' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Export JPG', exact: true }),
  ).toBeDisabled();
  await shot(page, 'empty');
});

test('one frame at Fit', async ({ page }) => {
  await openPhotos(page, [landscape], landscapeName);
  await expect(
    page.getByRole('button', { name: 'Fit', exact: true }),
  ).toBeEnabled();
  await shot(page, 'single-frame-fit');
});

test('multi-frame roll with a portrait selected', async ({ page }) => {
  await openPhotos(page, [landscape, portrait, macro], landscapeName);
  await page.getByRole('button', { name: `Photo 2: ${portraitName}` }).click();
  await expect(preview(page, portraitName)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Fit', exact: true }),
  ).toBeEnabled();
  await page.locator('details[data-section="crop"] > summary').click();
  await page.getByLabel('Crop aspect ratio').click();
  await page.getByRole('option', { name: '1:1', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.locator('details[data-section="crop"] > summary').click();
  const thumbnail = page
    .getByRole('button', { name: `Photo 2: ${portraitName}` })
    .locator('img');
  await expect
    .poll(() =>
      thumbnail.evaluate(
        (image: HTMLImageElement) => image.naturalWidth / image.naturalHeight,
      ),
    )
    .toBeCloseTo(1);
  await shot(page, 'portrait-roll');
});

test('manual zoom and overview', async ({ page }) => {
  await openPhotos(page, [landscape, portrait], landscapeName);
  await page.getByRole('button', { name: '100%', exact: true }).click();
  await expect(page.getByLabel('Photo viewport')).toHaveAttribute(
    'data-view-scale',
    '1',
  );
  await shot(page, 'zoomed-frame');
});

test('photo actions while reviewing a roll', async ({ page }) => {
  await openPhotos(page, [landscape, portrait], landscapeName);
  await page.getByRole('button', { name: 'Photo actions' }).click();
  await expect(
    page.getByRole('menuitem', { name: 'Dispose roll…' }),
  ).toBeVisible();
  await shot(page, 'photo-actions');
});

test('about and project branding', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'FrameLab', exact: true }).click();
  await page.getByRole('menuitem', { name: 'About FrameLab' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await shot(page, 'about');
});
