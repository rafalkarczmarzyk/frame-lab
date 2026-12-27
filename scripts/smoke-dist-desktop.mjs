import process from 'node:process';
import { _electron as electron, expect } from '@playwright/test';
import { assertDesktopTestEnvironment } from './desktop-test-environment.mjs';
import {
  checkPhotoWorkflow,
  prepareRawExport,
  verifyRawTiff,
} from '../tests/photo-workflow.mjs';
import { verifyDesktopLicenseReader } from './desktop-license-reader.mjs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

if (process.platform === 'darwin')
  assertDesktopTestEnvironment(process.platform, process.env);
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const profile = await mkdtemp(join(tmpdir(), 'framelab-dist-smoke-'));
const mount = join(profile, 'dmg');
const executables = {
  darwin: join(mount, 'FrameLab.app/Contents/MacOS/FrameLab'),
  win32: 'release/ci/win-unpacked/FrameLab.exe',
  linux: `release/ci/FrameLab-${version}-linux-x86_64.AppImage`,
};
const env = { ...process.env, FRAMELAB_TEST_UPDATE_FEED: '1' };
delete env.ELECTRON_RUN_AS_NODE;
let app;
let mounted = false;
try {
  if (process.platform === 'darwin') {
    await mkdir(mount);
    execFileSync('hdiutil', [
      'attach',
      '-readonly',
      '-nobrowse',
      '-mountpoint',
      mount,
      `release/ci/FrameLab-${version}-mac-arm64.dmg`,
    ]);
    mounted = true;
  }
  if (process.platform === 'linux') env.APPIMAGE_EXTRACT_AND_RUN = '1';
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
  page.setDefaultTimeout(15_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (dialog) => dialog.accept());
  await expect(page).toHaveTitle('FrameLab');
  await verifyDesktopLicenseReader(app, page, true);
  await page.context().setOffline(true);
  const resize = (width, height) =>
    app.evaluate(
      ({ BrowserWindow }, size) =>
        BrowserWindow.getAllWindows()[0].setContentSize(
          size.width,
          size.height,
        ),
      { width, height },
    );
  await resize(1280, 800);
  // The hosted macOS window can receive clicks without owning keyboard focus.
  await checkPhotoWorkflow(page, () => resize(970, 660), {
    dispatchZoomKey: process.platform === 'darwin',
  });
  const output = join(profile, 'raw-output.tif');
  await app.evaluate(({ dialog }, filePath) => {
    // Keep the real IPC and file-writing path, replacing only the OS picker.
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
  }, output);
  const exportButton = await prepareRawExport(page);
  await exportButton.click();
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
  expect(errors).toEqual([]);
} catch (error) {
  console.error(error);
  throw error;
} finally {
  if (app && process.platform === 'win32') {
    const child = app.process();
    if (child.exitCode === null && child.pid) {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        timeout: 10_000,
      });
    }
  } else if (app) {
    // The smoke profile can contain unsaved edits after rotating the RAW.
    // Exit the isolated process without opening the interactive close prompt.
    const closed = app.waitForEvent('close', { timeout: 15_000 });
    await app
      .evaluate(({ app }) => {
        setImmediate(() => app.exit(0));
      })
      .catch(() => app.process().kill());
    await closed;
  }
  if (mounted) execFileSync('hdiutil', ['detach', mount]);
  await rm(profile, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 500,
  });
}
