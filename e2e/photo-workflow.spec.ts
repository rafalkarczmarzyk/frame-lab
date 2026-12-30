import { test, expect } from '@playwright/test';
import {
  calibrateRoll,
  checkPhotoWorkflow,
  chooseFiles,
  frame,
  frames,
  landscape,
  openWebStart,
  portrait,
  portraitName,
  readyFrame,
  rollSetup,
} from '../tests/photo-workflow.mjs';

test.beforeEach(async ({ page }) => {
  await openWebStart(page);
  await expect(page).toHaveTitle('FrameLab');
});

test('inspect one frame, extend the roll, and restore the view', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await checkPhotoWorkflow(page, () =>
    page.setViewportSize({ width: 1050, height: 700 }),
  );
});

test('opens scans from the start screen and undoes frame removal', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await chooseFiles(page, 'Choose files…', [landscape, portrait]);
  const setup = rollSetup(page);
  await expect(
    setup
      .getByRole('list', { name: 'Roll frames' })
      .getByRole('listitem')
      .filter({ hasText: portraitName }),
  ).toBeVisible();
  const open = setup.getByRole('button', { name: 'Open roll', exact: true });
  await expect(open).toBeDisabled();
  await calibrateRoll(page);
  await open.click();
  await expect(frames(page)).toHaveCount(2);
  await frame(page, portraitName).click();
  await readyFrame(page, portraitName);

  await frame(page, portraitName).hover();
  await page
    .getByRole('button', {
      name: `Remove from roll: ${portraitName}`,
      exact: true,
    })
    .click();
  const confirmation = page.getByRole('dialog', {
    name: 'Remove frame from roll?',
  });
  await expect(confirmation).toContainText(portraitName);
  await confirmation
    .getByRole('button', { name: 'Remove from roll', exact: true })
    .click();
  await expect(frames(page)).toHaveCount(1);

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(frames(page)).toHaveCount(2);
  await expect(frames(page).nth(1)).toHaveAccessibleName(
    `Photo 2: ${portraitName}`,
  );
  await frame(page, portraitName).click();
  await readyFrame(page, portraitName);
});
