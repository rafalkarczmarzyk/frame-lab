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
single download and in a roll ZIP. Verify RAW import and export with the same
real RAW samples in each desktop package and the web build. Switch frames
while detail is loading, cancel a roll export, then save again. Launch the
actual DMG-installed app, portable EXE, and AppImage when checking packages.
The current package smoke checks cover startup and JPEG import. Record RAW
verification separately for each package.

`apps/web` and `apps/desktop` mount the editor in `packages/editor`;
`packages/core` holds shared models and platform-independent logic.
The Storybook caption composer and its export live in
`packages/editor/src/features/composer`. Tests for the desktop preset files
adapter live beside its implementation in `apps/desktop/src`.

Desktop packages use ID `com.framelab.desktop` and the private dev bundle
uses `com.framelab.desktop.dev`. Electron profile data lives in
`app.getPath('appData')/FrameLab`. App configuration uses
`~/FrameLab/config.json`. Both paths are separate from FrameNote.

The desktop launcher and packaging scripts cache the pinned LibRaw tools
under `release/native-tools`. macOS and Windows use verified upstream binary
archives. Linux uses a verified source archive and requires a C++ compiler,
make, pkg-config, and JPEG and Little CMS development libraries for decoder
and color profile support. FrameLab uses `raw-identify` for RAW dimensions.
The macOS launcher can fall back to the system decoder for Canon CR3 previews.

Browser RAW decoding uses the worker and WebAssembly assets from `libraw-wasm`.
The public web app is hosted on [Netlify](https://framelabapp.netlify.app/).
Serve the web build over HTTPS (or localhost) with
`Cross-Origin-Opener-Policy: same-origin` and
`Cross-Origin-Embedder-Policy: require-corp` on the app and worker responses.
Vite supplies these headers for development and preview. Netlify reads them
from `public/_headers`, which Vite copies to the web build root. On other
hosts, configure the same headers for browser RAW support. The current web decoder embeds
LibRaw 0.22.1; desktop uses 0.22.3.

GitHub Actions runs web checks and builds desktop packages for macOS arm64,
Windows x64, and Linux x64. CI package artifacts are retained for seven days.

Record completed user-facing changes in English under `Unreleased` in
[CHANGELOG.md](../CHANGELOG.md). At release time, move the selected entries
into a dated version section and synchronize the manifests on `master`.

- **Desktop packages** can be run manually to build DMG, EXE, and AppImage
  artifacts for seven days.
- A matching `v<version>` tag triggers **Desktop release**. Version validation
  and unit tests must pass before packaging. The workflow builds the three
  desktop packages and a source archive, verifies the uploaded assets, and
  publishes the release as Latest. Alpha, beta, and RC versions retain their
  channel suffix in the title and tag.
- A confirmed hosted-runner allocation failure can retry the failed jobs
  after five minutes, with a limit of four attempts including manual retries.
  The retry uses the same run and tag.
- If the tagged package and source jobs succeeded but publishing failed, run
  **Complete desktop draft** on `master` with the original build run ID and tag.
  The workflow checks the provenance and completes an unpublished draft from
  the original artifacts.

See [source distribution](SOURCE_DISTRIBUTION.md) and
[licensing](../LICENSING.md) before distributing builds.
