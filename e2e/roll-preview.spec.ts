import { expect, test } from '@playwright/test';
import { basename } from 'node:path';
import { portraitFixture, wildlifeFixture } from '../tests/fixtures.js';

test('inversion adjustments stay with their frame and reset independently', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .getByLabel('Choose photos')
    .setInputFiles([wildlifeFixture.path, portraitFixture.path]);
  const firstFrame = page.getByRole('button', {
    name: `Photo 1: ${basename(wildlifeFixture.path)}`,
  });
  const secondFrame = page.getByRole('button', {
    name: `Photo 2: ${basename(portraitFixture.path)}`,
  });
  await expect(firstFrame).toHaveAttribute('aria-pressed', 'true');
  await expect(secondFrame).toBeVisible();

  const exponent = page.getByRole('slider', { name: 'Reference Exponent' });
  await expect(exponent).toHaveAttribute('aria-valuenow', '1');
  await exponent.press('End');
  await expect(exponent).toHaveAttribute('aria-valuenow', '5');
  await secondFrame.click();
  await expect(exponent).toHaveAttribute('aria-valuenow', '1');
  await firstFrame.click();
  await expect(exponent).toHaveAttribute('aria-valuenow', '5');
  await page
    .getByRole('button', { name: 'Reset inversion adjustments' })
    .click();
  await expect(exponent).toHaveAttribute('aria-valuenow', '1');
});
