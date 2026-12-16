import { test, expect } from '@playwright/test';
import { checkPhotoWorkflow } from '../tests/photo-workflow.mjs';

test('inspect one photo, extend the roll, and restore the view', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page).toHaveTitle('FrameLab');
  await checkPhotoWorkflow(page, () =>
    page.setViewportSize({ width: 1050, height: 700 }),
  );
});

test('asks before resetting a sampled color and restores it with Undo', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .getByLabel('Choose photos')
    .setInputFiles(
      new URL(
        '../tests/fixtures/negative-scans/park-preview.jpg',
        import.meta.url,
      ).pathname,
    );

  await page.getByRole('button', { name: 'Pick neutral', exact: true }).click();
  await page.getByLabel('Photo viewport', { exact: true }).click();
  await page.getByRole('button', { name: 'Pick neutral', exact: true }).click();

  const reset = async () => {
    await page.getByRole('button', { name: 'Preset actions' }).click();
    await page.getByRole('menuitem', { name: 'Reset to saved' }).click();
  };
  await reset();
  const confirm = page.getByRole('dialog', {
    name: 'Discard unsaved changes?',
  });
  await expect(confirm).toContainText('will replace saved sample points');
  await confirm.getByRole('button', { name: 'Cancel' }).click();

  await reset();
  await confirm.getByRole('button', { name: 'Discard changes' }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();

  await reset();
  await expect(confirm).toBeVisible();
});
