import process from 'node:process';
import { _electron as electron, expect } from '@playwright/test';
import { assertDesktopTestEnvironment } from './desktop-test-environment.mjs';
import { checkPhotoWorkflow } from '../tests/photo-workflow.mjs';
import { verifyDesktopLicenseReader } from './desktop-license-reader.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
if (process.platform === 'darwin')
  assertDesktopTestEnvironment(process.platform, process.env);
const executables = {
  darwin: 'release/ci/mac-arm64/FrameLab.app/Contents/MacOS/FrameLab',
  win32: 'release/ci/win-unpacked/FrameLab.exe',
  linux: 'release/ci/linux-unpacked/framelab',
};
const profile = await mkdtemp(join(tmpdir(), 'framelab-dist-smoke-'));
const env = { ...process.env, FRAMELAB_TEST_UPDATE_FEED: '1' };
delete env.ELECTRON_RUN_AS_NODE;
let app;
try {
  app = await electron.launch({
    executablePath: resolve(executables[process.platform]),
    args: [
      '--user-data-dir=' + join(profile, 'profile'),
      // Only the isolated Linux CI smoke process; installed apps keep sandboxing.
      ...(process.platform === 'linux' && process.env.CI
        ? ['--no-sandbox']
        : []),
    ],
    env,
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (dialog) => dialog.accept());
  await expect(page).toHaveTitle('FrameLab');
  await verifyDesktopLicenseReader(app, page, true);
  await page.context().setOffline(true);
  const resize = (width, height) => app.evaluate(
    ({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(size.width, size.height),
    { width, height },
  );
  await resize(1280, 800);
  await checkPhotoWorkflow(page, () => resize(970, 660));
  expect(errors).toEqual([]);
} finally {
  await app?.close();
  await rm(profile, { recursive: true, force: true });
}
