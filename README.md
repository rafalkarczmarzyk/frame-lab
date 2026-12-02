# FrameLab

<img src="public/favicon.svg" alt="FrameLab film frame icon" width="72" height="72" />

FrameLab is a local workspace for digitally developing color film negatives.
The first iteration imports JPEG and PNG scans and lets you inspect individual
frames in a film roll. The macOS desktop app also opens Canon CR3 files with
the system RAW decoder. The web app and Electron desktop app share the same editor.

## Quick start

Use Node.js from [`.nvmrc`](.nvmrc) and the pnpm version pinned in
[`package.json`](package.json).

```sh
pnpm install --frozen-lockfile
pnpm dev              # Web at http://localhost:3000
pnpm desktop          # Electron with live reload
pnpm build            # Production web build
pnpm desktop:compile  # Desktop renderer and adapter
```

Choose **Add photos** to open one or more files at once, or drop files over the
photo viewport. Repeat to extend the roll. Click a thumbnail to switch frames.
Use the toolbar or Navigator to zoom. Pan with the middle mouse button, Space
and drag, or the Navigator overview. **Fit** recenters the frame and adapts to
window size. **Export** saves the current frame as TIFF, PNG, or JPEG, or the
entire roll as one ZIP archive.

The planned workflow starts with Canon EOS R6 Mark II CR3 scans, converts the
entire color-negative roll, allows frame-by-frame correction, then exports a
frame or the full roll as 16-bit TIFF or 8-bit PNG/JPEG.

See [development](docs/DEVELOPMENT.md), [design system](docs/DESIGN_SYSTEM.md),
[upstream provenance](docs/UPSTREAM.md), and [licensing](LICENSING.md).
