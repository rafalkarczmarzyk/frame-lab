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
- Enable Negative Conversion for color negatives and refine it by sampling the film base or neutral spots.
- Adjust color and tone, crop, rotate, and flip frames. Inspect details with the Navigator and RGB histogram.
- Switch between frames in a film roll and save per-photo edits in portable `.framelab` files.
- Export a frame as 16-bit TIFF, 8-bit PNG, or 8-bit JPEG, or save the full roll as a ZIP.

## Image processing pipeline

The diagram follows render order. Controls from one sidebar section can act
at multiple points. Export decodes the original at full resolution and runs the
same color conversion as the preview before applying output geometry. Sidebar
switches bypass a module's adjustments while retaining its settings. New
frames open with **Negative Conversion** off. The remaining modules work on the
linear scan until conversion is enabled. Disabling **Input Levels** uses
automatic black and white points with neutral gamma.

```mermaid
---
config:
  flowchart:
    wrappingWidth: 300
    rankSpacing: 30
---
flowchart TD
    source["<div style='text-align:left'><b>Import</b><br/>Open a scan from disk.<br/><br/>• Camera RAW<br/>• JPEG or PNG</div>"]
    decode["<div style='text-align:left'><b>Decode</b><br/>Read the scan pixels.<br/><br/>• LibRaw for camera RAW<br/>• Image decoder for JPEG and PNG</div>"]
    enabled{"Negative Conversion enabled?"}
    rawMatch["<div style='text-align:left'><b>RAW Decoder</b><br/>Apply optional embedded preview matching before calibration and editing.<br/><br/>• Match Embedded Preview: brightness, contrast and color<br/>• Limit channel attenuation from color matching when developing negatives<br/>• Baseline Exposure</div>"]
    cameraJpeg["<div style='text-align:left'><b>Embedded raster preview</b><br/>Align to the RAW orientation, show immediately, and supply the matching and split comparison reference.</div>"]
    rawCompare["<div style='text-align:left'><b>RAW comparison preview</b><br/>Encode RAW Decoder output to sRGB and use the same orientation and crop as the embedded preview.</div>"]
    calibration["<div style='text-align:left'><b>Negative Conversion</b><br/>Calibrate from the film base and analysis area.<br/><br/>• Film base, analysis area and neutral spots resampled from saved coordinates</div>"]
    invert["<div style='text-align:left'><b>Negative Conversion</b><br/>Convert the scan to a linear positive.<br/><br/>• Reference Exponent<br/>• Red Ratio<br/>• Blue Ratio</div>"]
    balance["<div style='text-align:left'><b>Color</b><br/>Set channel balance using manual settings or a saved sample location.<br/><br/>• Temperature<br/>• Tint</div>"]
    exposure["<div style='text-align:left'><b>Tone</b><br/>Scale brightness before input levels.<br/><br/>• Exposure</div>"]
    levels["<div style='text-align:left'><b>Input Levels</b><br/>Set the input luminance range.<br/><br/>• Black point: Auto or manual<br/>• White point: Auto or manual</div>"]
    vignette["<div style='text-align:left'><b>Vignette Correction</b><br/>Darken or brighten toward the edges of the exposed frame.<br/><br/>• Frame bounds<br/>• Amount<br/>• Start Radius<br/>• Full Strength Radius</div>"]
    gamma["<div style='text-align:left'><b>Input Levels</b><br/>Shape the normalized midtones.<br/><br/>• Midtone gamma</div>"]
    shoulder["<div style='text-align:left'><b>Highlight mapping</b><br/>Map luminance and limit chroma.</div>"]
    saturation["<div style='text-align:left'><b>Color</b><br/>Adjust color intensity.<br/><br/>• Saturation</div>"]
    tone["<div style='text-align:left'><b>Tone</b><br/>Shape the tonal response.<br/><br/>• Contrast<br/>• Highlights<br/>• Shadows<br/>• Whites<br/>• Blacks</div>"]
    colorByTone["<div style='text-align:left'><b>Color by tone</b><br/>Balance shadows and highlights independently.<br/><br/>• Shadow temperature<br/>• Shadow tint<br/>• Highlight temperature<br/>• Highlight tint</div>"]
    srgb["<div style='text-align:left'><b>Display encoding</b><br/>Convert the edited image to sRGB at the output bit depth.</div>"]
    histogram["<div style='text-align:left'><b>Histogram RGB</b><br/>Sample the full preview before crop and orientation.<br/><br/>• Scan: linear RGB<br/>• Positive / Edited scan: rendered sRGB</div>"]
    orientation["<div style='text-align:left'><b>Orientation</b><br/>Rotate and reflect the image.<br/><br/>• Quarter-turn rotation<br/>• Horizontal flip<br/>• Vertical flip</div>"]
    crop["<div style='text-align:left'><b>Crop</b><br/>Select the output area and straighten it.<br/><br/>• Crop bounds<br/>• Aspect ratio<br/>• Angle</div>"]
    preview["<div style='text-align:left'><b>Preview</b><br/>Display the edited frame.</div>"]
    export["<div style='text-align:left'><b>Export settings</b><br/>Encode the full-resolution image.<br/><br/>• TIFF: 16-bit, compression setting<br/>• PNG: 8-bit<br/>• JPEG: 8-bit, quality setting</div>"]
    metadata["<div style='text-align:left'><b>Metadata</b><br/>Embed optional fields at export.<br/><br/>• Camera<br/>• Lens<br/>• Film<br/>• Author<br/>• Date and time taken</div>"]
    output["<div style='text-align:left'><b>Output</b><br/>Save a single frame or the roll as a ZIP.</div>"]

    source --> decode
    decode -->|"RAW"| rawMatch --> enabled
    decode -->|"JPEG or PNG"| enabled
    enabled -->|"On"| calibration --> invert --> balance
    enabled -->|"Off"| balance
    source -.-> cameraJpeg
    cameraJpeg -.-> rawMatch
    rawMatch -.-> rawCompare
    cameraJpeg -.-> rawCompare
    rawCompare -.-> preview
    balance --> exposure --> levels --> vignette --> gamma --> shoulder
    shoulder --> saturation --> tone --> colorByTone --> srgb
    decode -.->|Scan| histogram
    srgb -.->|Positive or Edited scan| histogram
    srgb --> orientation --> crop
    crop --> preview
    crop --> export --> output
    metadata -.-> export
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

- [User guide](docs/USER_GUIDE.md) · [Image processing pipeline](docs/IMAGE_PIPELINE.md)
- [Desktop installation and packaging](docs/DESKTOP.md)
- [Development](docs/DEVELOPMENT.md) · [Design system](docs/DESIGN_SYSTEM.md)
- [Product context](docs/PRODUCT.md) · [Deferred ideas](docs/NICE_TO_HAVE.md)
- [Upstream provenance](docs/UPSTREAM.md) · [Changelog](CHANGELOG.md)

## License

FrameLab’s source code is licensed under **GPL-3.0-or-later**.
Copyright © 2026 Rafał Karczmarzyk. See [LICENSE](LICENSE) and
[licensing and asset exceptions](LICENSING.md).
