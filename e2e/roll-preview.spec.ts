import { expect, test } from '@playwright/test';
import {
  frame,
  landscape,
  landscapeName,
  openScanRoll,
  openWebStart,
  portrait,
  portraitName,
  readyFrame,
  rollSetup,
} from '../tests/photo-workflow.mjs';

test('keeps frame edits when applying and undoing roll settings', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await openWebStart(page);
  await openScanRoll(page, [landscape, portrait], {
    name: 'Original roll',
  });
  await readyFrame(page, landscapeName);

  const firstFrame = frame(page, landscapeName);
  const secondFrame = frame(page, portraitName);
  const brightness = page.getByRole('slider', { name: 'Frame brightness' });
  await expect(brightness).toHaveAttribute('aria-valuenow', '0');
  await brightness.press('End');
  await expect(brightness).toHaveAttribute('aria-valuenow', '4');
  await secondFrame.click();
  await readyFrame(page, portraitName);
  await expect(brightness).toHaveAttribute('aria-valuenow', '0');

  const settings = page.getByRole('button', {
    name: 'Roll settings',
    exact: true,
  });
  const setup = rollSetup(page);
  const name = setup.getByLabel('Roll name', { exact: true });
  const apply = setup.getByRole('button', {
    name: 'Apply roll settings',
    exact: true,
  });

  await settings.click();
  await expect(
    setup.getByRole('button', { name: 'Resample film base' }),
  ).toBeVisible();
  await name.fill('Renamed roll');
  await apply.click();
  await readyFrame(page, portraitName);

  await settings.click();
  await expect(name).toHaveValue('Renamed roll');
  await apply.click();
  await readyFrame(page, portraitName);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();

  await settings.click();
  await expect(name).toHaveValue('Original roll');
  await setup.getByRole('button', { name: 'Cancel', exact: true }).click();
  await firstFrame.click();
  await readyFrame(page, landscapeName);
  await expect(brightness).toHaveAttribute('aria-valuenow', '4');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(brightness).toHaveAttribute('aria-valuenow', '0');
});

test('copies temperature and tint from a sampled frame in the film strip', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await openWebStart(page);
  const sourceName = 'source.png';
  const targetName = 'target.png';
  const scans = await page.evaluate(
    (fixtures) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 96;
      const context = canvas.getContext('2d')!;
      return fixtures.map(({ name, color }) => {
        context.fillStyle = color;
        context.fillRect(0, 0, canvas.width, canvas.height);
        return { name, png: canvas.toDataURL('image/png').split(',')[1]! };
      });
    },
    [
      { name: sourceName, color: '#79894a' },
      { name: targetName, color: '#75835a' },
    ],
  );
  await openScanRoll(
    page,
    scans.map(({ name, png }) => ({
      name,
      mimeType: 'image/png',
      buffer: Buffer.from(png, 'base64'),
    })),
  );
  await readyFrame(page, sourceName);
  await page.getByRole('button', { name: 'Pick neutral', exact: true }).click();
  await page.getByLabel('Photo viewport', { exact: true }).click();

  const temperature = page.getByRole('slider', {
    name: 'Temperature',
    exact: true,
  });
  const tint = page.getByRole('slider', { name: 'Tint', exact: true });
  await expect(temperature).not.toHaveAttribute('aria-valuenow', '0');
  await expect(tint).not.toHaveAttribute('aria-valuenow', '0');
  const sampledTemperature = (await temperature.getAttribute('aria-valuenow'))!;
  const sampledTint = (await tint.getAttribute('aria-valuenow'))!;

  await frame(page, targetName).click();
  await readyFrame(page, targetName);
  await expect(temperature).toHaveAttribute('aria-valuenow', '0');
  await expect(tint).toHaveAttribute('aria-valuenow', '0');

  await frame(page, sourceName).hover();
  await page
    .getByRole('group', { name: `Settings for ${sourceName}`, exact: true })
    .getByRole('button', { name: 'Copy settings', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Copy settings' });
  await dialog.getByRole('button', { name: 'Select none' }).click();
  await dialog
    .getByRole('checkbox', { name: 'Temperature', exact: true })
    .check();
  await dialog.getByRole('checkbox', { name: 'Tint', exact: true }).check();
  await dialog.getByRole('button', { name: 'Copy', exact: true }).click();

  await page
    .getByRole('complementary', { name: 'Photo tools' })
    .getByRole('button', { name: 'Paste settings', exact: true })
    .click();
  await expect(temperature).toHaveAttribute(
    'aria-valuenow',
    sampledTemperature,
  );
  await expect(tint).toHaveAttribute('aria-valuenow', sampledTint);
  await expect(frame(page, targetName)).toHaveAttribute('aria-pressed', 'true');
});
