import { test, expect } from '@playwright/test';
import { checkPhotoWorkflow } from '../tests/photo-workflow.mjs';

test('inspect one photo, extend the roll, and restore the view', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('FrameLab');
  await checkPhotoWorkflow(page, () => page.setViewportSize({ width: 1050, height: 700 }));
});
