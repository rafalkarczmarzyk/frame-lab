import { expect, test } from '@playwright/test';
import { basename } from 'node:path';
import { portraitFixture, wildlifeFixture } from '../tests/fixtures.js';

test('film roll retains the developed crop while comparing and switching frames', async ({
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
  const thumbnail = firstFrame.locator('img');
  const ratio = () =>
    thumbnail.evaluate(
      (image: HTMLImageElement) => image.naturalWidth / image.naturalHeight,
    );

  await expect(secondFrame).toBeVisible();
  await expect.poll(ratio).toBeGreaterThan(1.2);
  await page.locator('details[data-section="crop"] > summary').click();
  await page.getByLabel('Crop aspect ratio').click();
  await page.getByRole('option', { name: '1:1', exact: true }).click();
  await expect.poll(ratio).toBeGreaterThan(1.2);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect.poll(ratio).toBeCloseTo(1);

  const developedCrop = await thumbnail.getAttribute('src');
  await page.getByRole('radio', { name: 'Negative', exact: true }).click();
  await expect(thumbnail).toHaveAttribute('src', developedCrop!);
  await secondFrame.click();
  await expect(secondFrame).toHaveAttribute('aria-pressed', 'true');
  await expect(thumbnail).toHaveAttribute('src', developedCrop!);
  await firstFrame.click();
  await expect(firstFrame).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(ratio).toBeCloseTo(1);
  await page.getByRole('radio', { name: 'Positive', exact: true }).click();
  const initialCrop = await thumbnail.getAttribute('src');
  await page
    .getByRole('slider', { name: 'Exposure', exact: true })
    .press('End');
  await expect(thumbnail).not.toHaveAttribute('src', initialCrop!);
  await expect.poll(ratio).toBeCloseTo(1);

  const exponent = page.getByRole('slider', { name: 'Reference Exponent' });
  await expect(exponent).toHaveAttribute('aria-valuenow', '1');
  await exponent.press('End');
  await expect(exponent).toHaveAttribute('aria-valuenow', '4');
  await secondFrame.click();
  await expect(exponent).toHaveAttribute('aria-valuenow', '1');
  await firstFrame.click();
  await expect(exponent).toHaveAttribute('aria-valuenow', '4');
  await page.getByRole('button', { name: 'Reset reference exponent' }).click();
  await expect(exponent).toHaveAttribute('aria-valuenow', '1');
});
