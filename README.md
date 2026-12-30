<p align="center">
  <img src="packages/editor/src/assets/graphics/framelab-macos-icon.png" alt="FrameLab app icon" width="160" height="160" />
</p>

<h1 align="center">FrameLab</h1>
<h2 align="center">Develop your color negatives.</h2>

<p align="center">
  Develop a roll of scans into consistent positives, then export to Lightroom.<br />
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
The web and Electron apps share the same photo workspace. Choose **Create roll** on the start screen to open roll setup.

## Features

- Develop camera RAW, JPEG and PNG scans in a roll with one or more scans.
- Choose a film profile and use its default calibration or sample an unexposed patch for the roll.
- Normalize differences in scan exposure time on linear RAW when camera settings match.
- Review positives in a grid, then rotate, flip, crop or straighten individual frames.
- Save and reopen portable roll projects that link to the original scans.
- Export a 16-bit TIFF for Lightroom, an 8-bit PNG or JPEG, or a ZIP of the whole roll.

## Image processing pipeline

The film strip lists saved frames before decoding their scans. Preview and export
use the same calibration and film profile. Export decodes
the original at full resolution. The reference exposure is read from the scan
used to sample the film base.

```mermaid
flowchart TD
    source[Original scan] --> decode{Decode input}
    source -.-> referencePreview[Early reference preview when available]
    decode -->|Full reference scan| sample
    decode -->|Camera RAW| raw[LibRaw linear camera RGB]
    decode -->|JPEG or PNG| raster[Linearize decoded raster]
    raw --> time[Normalize shutter time when EXIF and scan settings match]
    sample[Unexposed film-base sample and reference EXIF] --> time
    sample --> invert[Film-base normalization and inversion]
    time --> invert
    raster --> invert
    invert --> brightness[Starting brightness and manual EV on the positive]
    invert -.-> estimate[Estimate starting brightness from roll highlights]
    estimate -.-> brightness
    brightness --> tone[Film profile tone and highlight compression]
    tone --> output[Output encoding and frame geometry]
    output -->|Preview resolution| grid[Grid and frame detail]
    output -->|Original resolution| export[TIFF, JPEG or PNG]
    export --> zip[Frame or roll ZIP]
```

See the [technical reference](docs/IMAGE_PIPELINE.md) for format and
calibration details.

## Quick start

[Open FrameLab in your browser](https://framelabapp.netlify.app/), choose **Create roll**,
choose a film profile and add scans. In **Calibration**, use **Default** if it matches your scanning setup or choose **Custom**
to sample the film base from an unexposed reference scan. The calibration is saved with the roll. Choose **Open roll** to return to the photo workspace with the developed frames.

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
