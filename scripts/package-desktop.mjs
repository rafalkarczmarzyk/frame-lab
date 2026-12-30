// SPDX-FileCopyrightText: 2026 Rafał Karczmarzyk
// SPDX-License-Identifier: GPL-3.0-or-later
import { configureDesktopTools, verifyDesktopApp } from './tools-desktop.mjs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { createDesktopDmg } from './create-dmg-desktop.mjs';
import { packager } from '@electron/packager';
import { cp, mkdir, rm } from 'node:fs/promises';
import { stageDesktopLegal } from './stage-desktop-legal.mjs';
import { verifyPackagedLegal } from './verify-packaged-legal.mjs';
import { desktopLibRawDirectory } from './desktop-libraw.mjs';
const signed = process.argv.includes('--signed');
const identity = process.env.DEVELOPER_ID?.trim();
if (signed) {
  if (process.platform !== 'darwin')
    throw new Error('Signed desktop packaging requires macOS.');
  if (!identity || identity === '-')
    throw new Error(
      'Set DEVELOPER_ID to the certificate name or SHA-1 shown by security find-identity -v -p codesigning. Ad hoc signing is not supported by --signed.',
    );
  const available = execFileSync(
    'security',
    ['find-identity', '-v', '-p', 'codesigning'],
    { encoding: 'utf8' },
  );
  const matches = [
    ...available.matchAll(/\d+\) ([A-F0-9]{40}) "([^"]+)"/g),
  ].filter(
    ([, hash, name]) => name === identity || hash === identity.toUpperCase(),
  );
  if (new Set(matches.map(([, hash]) => hash)).size !== 1)
    throw new Error(
      'DEVELOPER_ID must match exactly one valid signing identity in the keychain.',
    );
  console.log(
    `Signing with ${matches[0][2]}. This build will not be notarized.`,
  );
}
const legacyIcon = 'apps/desktop/FrameLab-legacy.icns';
const icon = (await configureDesktopTools())
  ? ['apps/desktop/framelab.icon', legacyIcon]
  : legacyIcon;
const stage = 'release/staging';
await rm(stage, { recursive: true, force: true });
await mkdir(stage, { recursive: true });
for (const name of [
  'main.cjs',
  'window-geometry.cjs',
  'raw-ipc.cjs',
  'roll-project-ipc.cjs',
  'preload.cjs',
  'preset-files.cjs',
  'package.json',
  'renderer',
])
  await cp(`apps/desktop/${name}`, `${stage}/${name}`, { recursive: true });
await cp('release/desktop-build/update-check.cjs', `${stage}/update-check.cjs`);
await stageDesktopLegal(stage);
const libraw = await desktopLibRawDirectory();
const librawResource = `${stage}/libraw`;
await cp(libraw, librawResource, { recursive: true });
const result = await packager({
  dir: stage,
  out: 'release',
  name: 'FrameLab',
  executableName: 'FrameLab',
  platform: 'darwin',
  arch: 'arm64',
  appBundleId: 'com.framelab.desktop',
  appVersion: createRequire(import.meta.url)('../package.json').version.split(
    '-',
  )[0],
  buildVersion: createRequire(import.meta.url)('../package.json').version.split(
    '-',
  )[0],
  appCategoryType: 'public.app-category.photography',
  overwrite: true,
  prune: false,
  electronVersion: createRequire(import.meta.url)('electron/package.json')
    .version,
  electronZipDir: process.env.FRAMELAB_ELECTRON_ZIP_DIR,
  icon,
  ignore: [/^\/libraw(?:\/|$)/u],
  extraResource: [librawResource],
  osxSign: {
    identity: signed ? identity : '-',
    identityValidation: signed,
    ...(signed ? {} : { timestamp: 'none' }),
    continueOnError: false,
    type: 'distribution',
    preAutoEntitlements: false,
    optionsForFile: () => ({
      // Ad hoc signatures have no Team ID for Hardened Runtime library validation.
      hardenedRuntime: signed,
      entitlements: 'apps/desktop/entitlements.plist',
    }),
  },
  osxNotarize: false,
});
console.log(result.join('\n'));
verifyPackagedLegal(`${result[0]}/FrameLab.app/Contents/Resources`);
await rm(stage, { recursive: true, force: true });

verifyDesktopApp(`${result[0]}/FrameLab.app`);
console.log(
  signed
    ? 'Developer signature verified (not notarized).'
    : 'Ad hoc signature verified (not notarized; downloaded apps may require Open Anyway).',
);
if (!process.argv.includes('--no-dmg')) await createDesktopDmg(result[0]);
