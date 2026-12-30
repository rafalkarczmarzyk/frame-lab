import { stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page } from '@playwright/test';
import { chooseFiles, rollSetup } from './photo-workflow.mjs';

export const parkRaw = fileURLToPath(
  new URL('./fixtures/negative-scans/park.cr3', import.meta.url),
);
export const avenueRaw = fileURLToPath(
  new URL('./fixtures/negative-scans/avenue.cr3', import.meta.url),
);

export async function openCr3Roll(page: Page, paths: string[]) {
  // The CR3 fixtures have different camera settings. Exercise a portable v1
  // project with an unmeasured reference setup, which keeps scan exposure unchanged.
  const profile = {
    id: 'kodak-colorplus-200',
    revision: 1,
    film: 'Kodak ColorPlus 200',
    powers: [1.16, 1.08, 0.93],
    white: 4,
    highlightShoulder: 0.7,
    midtonePower: 1.5,
  };
  const roll = {
    type: 'framelab-roll',
    version: 1,
    id: 'cr3-test-roll',
    name: 'Park and avenue',
    profile,
    calibration: {
      profile: { id: profile.id, revision: profile.revision },
      base: [10066, 11619, 4668],
      reference: {
        input: 'raw',
        decodeMode: 'libraw-linear-camera-unity-v1',
        exposure: {},
      },
    },
    frames: await Promise.all(
      paths.map(async (path) => {
        const file = await stat(path);
        return {
          id: basename(path),
          source: {
            name: basename(path),
            size: file.size,
            lastModified: Math.trunc(file.mtimeMs),
          },
          orientation: { quarterTurns: 0, mirrored: false },
        };
      }),
    ),
  };

  await chooseFiles(page, 'Open roll…', {
    name: 'Park and avenue.framelab-roll.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(roll)),
  });
  const setup = rollSetup(page);
  await chooseFiles(page, 'Locate files…', paths);
  await expect(
    setup.getByText(
      `${paths.length} ${paths.length === 1 ? 'scan linked' : 'scans linked'}.`,
      { exact: true },
    ),
  ).toBeVisible();
  await setup.getByRole('button', { name: 'Open roll', exact: true }).click();
}
