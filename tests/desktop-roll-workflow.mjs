import { copyFile, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { expect } from '@playwright/test';
import {
  prepareRawExport,
  rawScan,
  readyFrame,
  tiffExportButton,
} from './photo-workflow.mjs';

export async function chooseDesktopSavePath(app, output) {
  // Replace only the OS picker. The renderer and IPC still write the real file.
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
  }, output);
}

export async function saveAndReopenDesktopRoll(app, page, directory) {
  const name = basename(rawScan);
  const scan = join(directory, name);
  await copyFile(rawScan, scan);
  await prepareRawExport(page, scan);

  const projectPath = join(directory, 'Untitled roll.framelab-roll.json');
  await chooseDesktopSavePath(app, projectPath);
  await page.getByRole('button', { name: 'Save roll', exact: true }).click();
  await expect(
    page.getByText('Film roll saved', { exact: true }),
  ).toBeVisible();

  const project = JSON.parse(await readFile(projectPath, 'utf8'));
  expect(project).toMatchObject({
    type: 'framelab-roll',
    frames: [{ source: { name, relativePath: name } }],
  });

  await page.getByRole('button', { name: 'Close roll', exact: true }).click();
  const recent = page.getByRole('region', { name: 'Continue editing' });
  await expect(
    recent.getByText('Untitled roll', { exact: true }),
  ).toBeVisible();
  await recent.getByRole('button', { name: 'Open roll', exact: true }).click();
  await readyFrame(page, name);
  return tiffExportButton(page);
}
