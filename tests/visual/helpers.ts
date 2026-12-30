import { expect, type Page } from '@playwright/test';
import {
  landscape,
  landscapeName,
  openScanRoll,
  portrait,
  readyFrame,
} from '../photo-workflow.mjs';

export async function openPhotos(page: Page) {
  await openScanRoll(page, [landscape, portrait]);
  await readyFrame(page, landscapeName);
}

export async function shot(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter((image) => image.currentSrc || image.getAttribute('src'))
        .map((image) => image.decode()),
    );
  });
  await expect(page).toHaveScreenshot(`${name}.png`);
}
