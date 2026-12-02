# Development

Run commands from the workspace root with the Node.js version in `.nvmrc`
and the pnpm version pinned in `package.json`.

| Command | Purpose |
| --- | --- |
| `pnpm install --frozen-lockfile` | Install the pinned workspace dependencies |
| `pnpm dev` | Web development server on port 3000 |
| `pnpm desktop` | Electron and loopback live development server on port 3001 |
| `pnpm build` | Typecheck and build to `apps/web/dist` |
| `pnpm desktop:compile` | Compile the Electron renderer and adapter |
| `pnpm desktop:preview` | Compile and launch the Electron app |
| `pnpm desktop:build` | Build a standalone macOS arm64 app |
| `pnpm desktop:dist` | Package a precompiled app for the current platform |
| `pnpm typecheck` | Check workspace TypeScript |
| `pnpm lint` | Check ESLint rules |
| `pnpm check:tokens` | Check semantic color tokens |
| `pnpm test:unit` | Run inherited and current Vitest tests |
| `pnpm test:e2e` | Verify import, the photo session and navigation in Chromium |
| `pnpm test:visual` | Compare six Chromium compositions with platform references |
| `pnpm test:desktop` | Smoke-test the compiled Electron app in a macOS graphical session |
| `pnpm storybook` | Start the shared component catalog on port 6006 |
| `pnpm build-storybook` | Build the static component catalog |

Install Chromium with `pnpm exec playwright install chromium`. On Linux CI
use `--with-deps`. Browser tests serve the production bundle. Run desktop and
browser suites sequentially. Review visual changes before accepting references.
See [visual scenarios](UI_VISUAL_TESTS.md).

The browser export scenario checks TIFF dimensions, bit depth and XMP in a
single download and in a roll ZIP. The macOS RAW check uses real CR3 files:
switch frames while detail is loading, cancel a roll export, then save again.

At the export refactor checkpoint, typecheck and the web, desktop and
Storybook builds passed. The browser export scenario and the macOS RAW
cancellation check had yet to run. Full lint reported existing
`no-control-regex` and `no-undef` errors.

`apps/web` and `apps/desktop` mount the editor in `packages/editor`;
`packages/core` holds shared models and platform-independent logic.
The Storybook caption composer and its export live in
`packages/editor/src/features/composer`. Tests for the desktop preset files
adapter live beside its implementation in `apps/desktop/src`.

Desktop packages use ID `com.framelab.desktop` and the private dev bundle
uses `com.framelab.desktop.dev`. Electron profile data lives in
`app.getPath('appData')/FrameLab`. App configuration uses
`~/FrameLab/config.json`. Both paths are separate from FrameNote.

On macOS, the development launcher and packaging scripts cache the pinned
LibRaw command-line tools in `release/native-tools`. The first run downloads
and verifies the upstream archive. FrameLab uses `raw-identify` to size the
embedded preview before decoding full RAW detail. The development launcher can
fall back to the system RAW decoder if the download or LibRaw preview fails.

GitHub Actions runs web checks and packages macOS arm64, Windows x64, and
Linux x64. Package outputs are workflow artifacts with seven-day retention.
Publication remains a separate release step. See [source distribution](SOURCE_DISTRIBUTION.md)
and [licensing](../LICENSING.md) before distributing builds.
