import { expect, test } from '@playwright/test';
import {
  createRoll,
  frame,
  landscape,
  openWebStart,
  portrait,
  portraitName,
  readyFrame,
  rollSetup,
} from '../photo-workflow.mjs';
import { openCr3Roll, parkRaw } from '../raw-roll.js';
import { openPhotos, shot } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await openWebStart(page);
});

test('start screen', async ({ page }) => {
  await expect(
    page.getByRole('button', { name: 'Create roll', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Open roll…', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Recent rolls' }),
  ).toBeVisible();
  await shot(page, 'empty');
});

test('one frame at Fit', async ({ page }) => {
  await openCr3Roll(page, [parkRaw]);
  await readyFrame(page, 'park.cr3');
  await expect(page.getByLabel('Photo viewport')).toHaveAttribute(
    'data-view-mode',
    'fit',
  );
  await shot(page, 'single-frame-fit');
});

test('multi-frame roll with a portrait selected', async ({ page }) => {
  await openPhotos(page);
  const portraitFrame = frame(page, portraitName);
  await portraitFrame.click();
  await readyFrame(page, portraitName);
  await page.getByLabel('Crop aspect ratio').click();
  await page.getByRole('option', { name: '1:1', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.locator('details[data-section="crop"] > summary').click();
  await expect
    .poll(() =>
      portraitFrame
        .locator('img')
        .evaluate(
          (image: HTMLImageElement) => image.naturalWidth / image.naturalHeight,
        ),
    )
    .toBeCloseTo(1);
  await shot(page, 'portrait-roll');
});

test('manual zoom and overview', async ({ page }) => {
  await openPhotos(page);
  await page.getByRole('button', { name: '100%', exact: true }).click();
  await expect(page.getByLabel('Photo viewport')).toHaveAttribute(
    'data-view-scale',
    '1',
  );
  await shot(page, 'zoomed-frame');
});

test('roll setup with a sampled film base', async ({ page }) => {
  await createRoll(page, [landscape, portrait], {
    name: 'Park',
  });
  const setup = rollSetup(page);
  await expect(
    setup.getByRole('img', {
      name: `Positive of ${portraitName}`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    setup.getByRole('button', { name: 'Open roll', exact: true }),
  ).toBeEnabled();
  await shot(page, 'roll-setup');
});

test('about and project branding', async ({ page }) => {
  await page.getByRole('button', { name: 'FrameLab', exact: true }).click();
  await page.getByRole('menuitem', { name: 'About FrameLab' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await shot(page, 'about');
});
