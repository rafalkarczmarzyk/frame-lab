import { defineConfig } from '@playwright/test';
import { buildInfo } from './scripts/build-info.mjs';
import process from 'node:process';
const port = Number(process.env.FRAMELAB_VISUAL_PORT ?? 4184);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw Error('Invalid FRAMELAB_VISUAL_PORT');
export default defineConfig({
  timeout: 60000,
  metadata: {
    revision: buildInfo().commit,
    dirty: buildInfo().dirty,
    platform: process.platform,
    node: process.version,
    chromiumRenderer: 'software (--disable-gpu)',
  },
  testDir: './tests/visual',
  workers: 1,
  retries: 0,
  updateSnapshots: 'none',
  outputDir: 'visual-test-results',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-visual-report', open: 'never' }],
  ],
  snapshotPathTemplate:
    '{testDir}/snapshots/{platform}/{projectName}/{testFilePath}/{testName}/{arg}{ext}',
  expect: {
    timeout: 15000,
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      threshold: 0,
      maxDiffPixels: 0,
    },
  },
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: 'Europe/Warsaw',
    colorScheme: 'dark',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium-desktop',
      use: {
        browserName: 'chromium',
        launchOptions: { args: ['--disable-gpu'] },
      },
    },
  ],
  webServer: [
    {
      command: `pnpm build && pnpm preview --host 127.0.0.1 --port ${port} --strictPort`,
      url: `http://127.0.0.1:${port}`,
      reuseExistingServer: false,
    },
  ],
});
