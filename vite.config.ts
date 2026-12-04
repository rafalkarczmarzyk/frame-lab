// SPDX-FileCopyrightText: 2026 Rafał Karczmarzyk
// SPDX-License-Identifier: GPL-3.0-or-later
import { buildInfo } from './scripts/build-info.mjs';
// @ts-expect-error Build helper is plain JavaScript.
import { legalMaterialsPlugin } from './scripts/legal-materials.mjs';
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const rawWebHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig(({ mode }) => ({
  root: fileURLToPath(
    new URL(
      mode === 'desktop' ? './apps/desktop' : './apps/web',
      import.meta.url,
    ),
  ),
  define: { __FRAMELAB_BUILD__: JSON.stringify(buildInfo()) },
  publicDir: fileURLToPath(new URL('./public', import.meta.url)),
  build: {
    outDir: mode === 'desktop' ? 'renderer' : 'dist',
    emptyOutDir: true,
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    ...(mode !== 'desktop' ? { headers: rawWebHeaders } : {}),
  },
  preview: { headers: rawWebHeaders },
  optimizeDeps: { exclude: ['libraw-wasm'] },
  plugins: [react(), tailwindcss(), legalMaterialsPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./packages/editor/src', import.meta.url)),
    },
  },
}));
