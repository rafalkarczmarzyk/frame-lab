// SPDX-FileCopyrightText: 2026 Rafał Karczmarczyk
// SPDX-License-Identifier: GPL-3.0-or-later
import { build } from 'esbuild';

export function buildDesktopAdapter(repositoryRoot) {
  return build({
    absWorkingDir: repositoryRoot,
    entryPoints: ['apps/desktop/src/preset-files.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: 'apps/desktop/preset-files.cjs',
    metafile: true,
  });
}
