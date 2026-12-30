// SPDX-FileCopyrightText: 2026 Rafał Karczmarzyk
// SPDX-License-Identifier: GPL-3.0-or-later
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { build, Platform, Arch } from 'electron-builder';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { stageDesktopLegal } from './stage-desktop-legal.mjs';
import { verifyPackagedLegal } from './verify-packaged-legal.mjs';
import { configureDesktopTools } from './tools-desktop.mjs';
import { desktopLibRawDirectory } from './desktop-libraw.mjs';
import {
  stageLibRawRuntime,
  verifyLibRawRuntime,
} from './stage-libraw-runtime.mjs';

// Isolated staging avoids packaging workspace dependencies or stale local builds.
const stage = await mkdtemp(join(tmpdir(), 'framelab-dist-'));
const root = process.cwd();
const useComposer =
  process.platform === 'darwin' && (await configureDesktopTools());
const librawSource = await desktopLibRawDirectory();
const manifest = JSON.parse(await readFile('package.json', 'utf8'));
const electron = JSON.parse(
  await readFile('node_modules/electron/package.json', 'utf8'),
);
const platforms = {
  darwin: Platform.MAC,
  win32: Platform.WINDOWS,
  linux: Platform.LINUX,
};
const target = platforms[process.platform];
if (!target) throw Error('Unsupported packaging platform');
const arch = process.platform === 'darwin' ? Arch.arm64 : Arch.x64;
await rm('release/ci', { recursive: true, force: true });
await rm(stage, { recursive: true, force: true });
await mkdir(stage, { recursive: true });
const libraw = join(stage, 'libraw-runtime');
await stageLibRawRuntime(librawSource, libraw);
for (const file of [
  'main.cjs',
  'window-geometry.cjs',
  'raw-ipc.cjs',
  'roll-project-ipc.cjs',
  'preload.cjs',
  'preset-files.cjs',
  'renderer',
]) {
  await cp(`apps/desktop/${file}`, `${stage}/${file}`, { recursive: true });
}
await cp('release/desktop-build/update-check.cjs', `${stage}/update-check.cjs`);
await writeFile(
  `${stage}/package.json`,
  JSON.stringify(
    {
      name: 'framelab',
      version: manifest.version,
      main: 'main.cjs',
      description: 'Local photo captions and metadata editor',
      author: 'FrameLab contributors',
      license: 'GPL-3.0-or-later',
      packageManager: 'npm@10.9.2',
    },
    null,
    2,
  ),
);
await stageDesktopLegal(stage);
const appIcon = resolve(
  root,
  'packages/editor/src/assets/graphics/framelab-macos-icon.png',
);
await build({
  projectDir: stage,
  targets: target.createTarget(undefined, arch),
  publish: 'never',
  config: {
    appId: 'com.framelab.desktop',
    productName: 'FrameLab',
    electronVersion: electron.version,
    directories: {
      app: stage,
      output: resolve(root, 'release/ci'),
      buildResources: resolve(root, 'apps/desktop'),
    },
    files: [
      'main.cjs',
      'window-geometry.cjs',
      'raw-ipc.cjs',
      'roll-project-ipc.cjs',
      'preload.cjs',
      'preset-files.cjs',
      'update-check.cjs',
      'renderer/**/*',
      'package.json',
      'LICENSE',
      'LICENSING.md',
      'PHOTOGRAPHS.txt',
    ],
    asar: true,
    extraResources: [{ from: libraw, to: 'libraw' }],
    async afterPack(context) {
      const resources =
        process.platform === 'darwin'
          ? `${context.appOutDir}/FrameLab.app/Contents/Resources`
          : `${context.appOutDir}/resources`;
      verifyPackagedLegal(resources);
      await verifyLibRawRuntime(libraw, join(resources, 'libraw'));
    },
    npmRebuild: false,
    artifactName: 'FrameLab-${version}-${os}-${arch}.${ext}',
    mac: {
      target: ['dmg'],
      icon: resolve(
        root,
        useComposer
          ? 'apps/desktop/framelab.icon'
          : 'apps/desktop/FrameLab-legacy.icns',
      ),
      category: 'public.app-category.photography',
      identity: '-',
      hardenedRuntime: false,
      notarize: false,
      entitlements: resolve(root, 'apps/desktop/entitlements.plist'),
      entitlementsInherit: resolve(root, 'apps/desktop/entitlements.plist'),
    },
    dmg: {
      sign: false,
      background: resolve(root, 'apps/desktop/installer/background.png'),
      window: { width: 640, height: 400 },
      contents: [
        { x: 180, y: 190, type: 'file' },
        { x: 460, y: 190, type: 'link', path: '/Applications' },
      ],
    },
    win: {
      target: ['portable'],
      icon: appIcon,
      artifactName: 'FrameLab-${version}-win-${arch}-portable.${ext}',
    },
    portable: { requestExecutionLevel: 'user' },
    linux: {
      target: ['AppImage'],
      category: 'Graphics',
      icon: appIcon,
      executableName: 'framelab',
    },
  },
});
if (process.platform === 'darwin') {
  execFileSync(
    'codesign',
    ['--verify', '--deep', '--strict', 'release/ci/mac-arm64/FrameLab.app'],
    { stdio: 'inherit' },
  );
}
await rm(stage, { recursive: true, force: true });
