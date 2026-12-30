import { assertDesktopTestEnvironment } from './desktop-test-environment.mjs';
import { stopDesktopSmoke } from './stop-desktop-smoke.mjs';
import { _electron as electron, expect } from '@playwright/test';
import { desktopExecutable } from './desktop-runtime.mjs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  checkPhotoWorkflow,
  discardRoll,
  verifyRawTiff,
} from '../tests/photo-workflow.mjs';
import {
  chooseDesktopSavePath,
  saveAndReopenDesktopRoll,
} from '../tests/desktop-roll-workflow.mjs';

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
  page.setDefaultTimeout(15_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await expect(page).toHaveTitle('FrameLab');
  const identity = await electronApp.evaluate(({ app }) => ({
    name: app.getName(),
    userData: app.getPath('userData'),
  }));
  expect(identity).toEqual({ name: 'FrameLab', userData: profile });
  const resize = (width, height) =>
    electronApp.evaluate(
      ({ BrowserWindow }, size) =>
        BrowserWindow.getAllWindows()[0].setContentSize(
          size.width,
          size.height,
        ),
      { width, height },
    );
  await resize(1280, 800);
  await checkPhotoWorkflow(page, () => resize(970, 660));
  await discardRoll(page);
  if (process.env.FRAMELAB_LIBRAW || process.env.FRAMELAB_PACKAGED) {
    const output = resolve(profileRoot, 'raw-output.tif');
    await saveAndReopenDesktopRoll(electronApp, page, profileRoot);
    await chooseDesktopSavePath(electronApp, output);
    await electronApp.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.send(
        'menu-command',
        'export',
      );
    });
    await expect
      .poll(
        () =>
          readFile(output).then(
            (bytes) => bytes.length,
            () => 0,
          ),
        { timeout: 15_000 },
      )
      .toBeGreaterThan(0);
    verifyRawTiff(await readFile(output));
    console.log('FrameLab desktop RAW export via menu command passed.');
  }
  expect(errors).toEqual([]);
  console.log('FrameLab desktop photo workflow passed.');
} finally {
  await stopDesktopSmoke(electronApp);
  await rm(profileRoot, { recursive: true, force: true });
}
