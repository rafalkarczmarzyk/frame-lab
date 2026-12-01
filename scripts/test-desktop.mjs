import { assertDesktopTestEnvironment } from './desktop-test-environment.mjs';
import { _electron as electron, expect } from '@playwright/test';
import { desktopExecutable } from './desktop-runtime.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { checkPhotoWorkflow } from '../tests/photo-workflow.mjs';

assertDesktopTestEnvironment(process.platform, process.env);
const executablePath =
  process.env.FRAMELAB_PACKAGED || (await desktopExecutable());
const profileRoot = await mkdtemp(resolve('.framelab-smoke-'));
const profile = resolve(profileRoot, 'user-data');
let electronApp;
try {
  electronApp = await electron.launch({
    executablePath,
    args: [
      ...(process.env.FRAMELAB_PACKAGED ? [] : [resolve('apps/desktop')]),
      `--user-data-dir=${profile}`,
    ],
  });
  const page = await electronApp.firstWindow();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await expect(page).toHaveTitle('FrameLab');
  const about = page.getByRole('button', { name: 'Close about FrameLab' });
  await expect(about).toBeVisible();
  await about.click();
  const identity = await electronApp.evaluate(({ app }) => ({
    name: app.getName(),
    userData: app.getPath('userData'),
  }));
  expect(identity).toEqual({ name: 'FrameLab', userData: profile });
  const resize = (width, height) => electronApp.evaluate(
    ({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(size.width, size.height),
    { width, height },
  );
  await resize(1280, 800);
  await checkPhotoWorkflow(page, () => resize(970, 660));
  expect(errors).toEqual([]);
  console.log('FrameLab desktop photo workflow passed.');
} finally {
  await electronApp?.close();
  await rm(profileRoot, { recursive: true, force: true });
}
