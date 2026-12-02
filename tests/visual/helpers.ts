import { expect, type Page } from '@playwright/test';
import { chooser, preview } from './photo-fixtures.js';

export async function openPhotos(page: Page, paths: string[], name: string) {
  await page.goto('/');
  await chooser(page).setInputFiles(paths);
  await expect(preview(page, name)).toBeVisible();
  await expect(page.locator('main[aria-busy]')).toHaveAttribute(
    'aria-busy',
    'false',
  );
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
