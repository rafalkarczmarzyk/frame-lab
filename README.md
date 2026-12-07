<p align="center">
  <img src="packages/editor/src/assets/graphics/framelab-macos-icon.png" alt="FrameLab app icon" width="160" height="160" />
</p>

<h1 align="center">FrameLab</h1>
<h2 align="center">Develop your color negatives.</h2>

<p align="center">
  Turn scans into positives, fine-tune each frame, and export the whole roll.<br />
  Photos stay on your device in the browser or desktop app.
</p>

<p align="center">
  <a href="CHANGELOG.md"><img src="https://img.shields.io/github/package-json/v/rafalkarczmarzyk/frame-lab?style=plastic&amp;label=version&amp;color=14CC60" alt="FrameLab version" /></a>
</p>

<p align="center">
  <a href="https://framelabapp.netlify.app/">Open FrameLab in your browser</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/USER_GUIDE.md">User guide</a> ·
  <a href="docs/DEVELOPMENT.md">Development</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

---

FrameLab is a local workspace for digitally developing color film negatives.
The web and Electron apps share the same editor.

## Features

- Import camera RAW, JPEG, and PNG scans individually or in batches. FrameLab uses LibRaw to decode RAW photos.
- Automatically invert color negatives and refine the conversion by sampling the film base or neutral spots.
- Adjust color and tone, crop, rotate, and flip frames. Inspect details with the Navigator and RGB histogram.
- Switch between frames in a film roll and save per-photo edits in portable `.framelab` files.
- Export a frame as 16-bit TIFF, 8-bit PNG, or 8-bit JPEG, or save the full roll as a ZIP.

## Image processing pipeline

The diagram follows render order. Controls from one sidebar section can act
at multiple points. Export decodes the original at full resolution and runs the
same color conversion as the preview before applying output geometry. Sidebar
switches bypass a module's adjustments while retaining its settings. Turning
off **Inversion** with **Color Negative** selected feeds the linear scan to the
remaining modules. Disabling **Input Levels** uses automatic black and white
points with neutral gamma.

```mermaid
flowchart TD
    source["Import RAW, JPEG or PNG"] --> decode["Decode and prepare scan pixels<br/>LibRaw for RAW · image decoder for JPEG/PNG"]
    decode --> process{"Inversion mode"}
    process -->|"Color negative"| enabled{"Inversion module enabled?"}
    enabled -->|"On"| calibration["Inversion · calibrate the scan<br/>Auto or sampled film base · Analysis area · neutral spots"]
    calibration --> invert["Inversion · convert to linear positive<br/>Reference Exponent · Red Ratio · Blue Ratio"]
    invert --> balance["Apply Temperature and Tint from Color<br/>and neutral gains when Inversion is on"]
    enabled -->|"Off"| balance
    balance --> exposure["Tone · apply Exposure"]
    exposure --> levels["Input Levels · normalize luminance<br/>Auto or manual black and white points"]
    levels --> vignette["Vignette Correction · apply radial gain<br/>Frame bounds · Amount · Start Radius · Full Strength Radius"]
    vignette --> gamma["Input Levels · apply midtone gamma"]
    gamma --> shoulder["Map luminance and limit chroma"]
    shoulder --> saturation["Color · apply Saturation"]
    saturation --> tone["Tone · apply Contrast, Highlights,<br/>Shadows, Whites and Blacks"]
    tone --> colorByTone["Color by tone · apply shadow and highlight<br/>Temperature and Tint"]
    colorByTone --> srgb["Encode developed pixels in sRGB"]
    process -->|"None"| scan["Render the scan without inversion"]
    srgb --> orientation["Orientation · quarter turns and flips"]
    scan --> orientation
    orientation --> crop["Crop · selection, aspect ratio and angle"]
    crop --> preview["Preview"]
    crop --> export{"Export settings · file format"}
    metadata["Metadata · optional camera, lens, film,<br/>author, date and time"] -.-> export
    export --> tiff["16-bit TIFF · compression"]
    export --> png["8-bit PNG"]
    export --> jpeg["8-bit JPEG · quality"]
    tiff --> output["Single file or one image per frame in a ZIP"]
    png --> output
    jpeg --> output
```

## Quick start

[Open FrameLab in your browser](https://framelabapp.netlify.app/) and choose
**Add photos** or drop scans onto the photo viewport to start a roll.

### Run locally

Use Node.js from [`.nvmrc`](.nvmrc) and the pnpm version pinned in
[`package.json`](package.json). From the repository root, install the
dependencies and run the web or desktop app.

```sh
pnpm install --frozen-lockfile
pnpm dev       # Web at http://localhost:3000
pnpm desktop   # Electron with live reload
```

For build commands and workspace setup, see [Development](docs/DEVELOPMENT.md).

## Documentation

- [User guide](docs/USER_GUIDE.md)
- [Desktop installation and packaging](docs/DESKTOP.md)
- [Development](docs/DEVELOPMENT.md) · [Design system](docs/DESIGN_SYSTEM.md)
- [Product context](docs/PRODUCT.md) · [Deferred ideas](docs/NICE_TO_HAVE.md)
- [Upstream provenance](docs/UPSTREAM.md) · [Changelog](CHANGELOG.md)

## License

FrameLab’s source code is licensed under **GPL-3.0-or-later**.
Copyright © 2026 Rafał Karczmarzyk. See [LICENSE](LICENSE) and
[licensing and asset exceptions](LICENSING.md).
