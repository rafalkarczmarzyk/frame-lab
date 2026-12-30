# Image processing pipeline

The [README diagram](../README.md#image-processing-pipeline) shows render
order. A roll supplies one film profile and one calibration, including the
measured channel values of unexposed film and the reference scan settings.

## From scan to positive

1. LibRaw decodes camera RAW to linear RGB16 in camera channels, with fixed
   channel multipliers and scene-dependent brightness adjustments disabled.
   This avoids clipping a channel during a pre-inversion sRGB transform.
   JPEG and PNG use the platform raster decoder and are linearized from sRGB.
2. For compatible RAW, scale the linear values by `reference seconds / scan
seconds`. The base remains in the reference exposure scale. A valid
   camera model, ISO, aperture and shutter time on both scans are required to
   apply the scale. Incomplete EXIF leaves the signal unchanged. Camera,
   lens, ISO and aperture differences are detected where the values are
   available. Users supply the same scan light and setup. Raster input has no
   time adjustment.
3. Normalize each scaled channel against the reference base and apply the
   film profile’s inversion powers. The optional starting-brightness estimate
   measures a high percentile of positive luminance in the central 80% of
   each compatible available scan, excluding transparent, clipped and
   zero-luminance samples. It takes the median across frames and maps it to
   the profile’s target relative to its white point. ColorPlus 200 starts with
   the 95th percentile, a target of 90% of the white point and an estimate
   limited to ±2 EV. The estimate is saved on the roll. Positive luminance
   receives the sum of the estimate and the manual roll and frame EV before
   the profile’s highlight shoulder and sRGB encoding.
4. Apply saved orientation and crop. Grid and detail use working-resolution
   previews. Export reopens and decodes each original in full resolution. TIFF
   uses 16-bit RGB with Deflate. JPEG and PNG are encoded at 8 bits per
   channel. PNG keeps source alpha. JPEG and TIFF composite source alpha over
   white. Areas outside the scan introduced by cropping render black. The
   roll ZIP stores one developed file per available frame.

The calibration picker displays a linear source preview with display scaling.
Its sample is measured against the full decoded scan and rejects clipped or
uneven patches. Preview scaling never contributes to the saved base. EXIF
describes the camera that digitized the film. Optional analog metadata is
stored separately and can be embedded in the positive.

## Project storage

The version 1 `.framelab-roll.json` file stores source references, scan EXIF where
available, geometry, optional export metadata and the active profile and
calibration values, plus optional starting and manual roll brightness. Roll settings
apply custom samples to the active roll. Desktop stores the reference scan in
the FrameLab data folder under `calibrations`, with a filename based on the
roll ID. The web app stores the scan in IndexedDB. The selected point and
thumbnail are stored locally outside the roll file. Previously saved library
entries remain readable in single-scan settings. Desktop project dialogs use `Rolls` next to the configuration file by
default. Local scan paths are used only for projects in that directory. Older per-frame `.framelab` sidecars can supply geometry and analog
metadata after validation against the original. The roll pipeline owns color
and tone.

## Film profile evaluation

The [roll development plan](plans/roll-development-workflow.md) uses a separate
evaluation entry point for the first ColorPlus 200 candidate. The evaluator
decodes camera RGB16 with fixed channel gains and reads exposure metadata with
ExifTool. The sampling dialog can display the embedded RAW preview or the
raster image while decoding the full reference scan. Point selection uses
the preview generated from the full decode, and the marker shows the selected
location. The shared core measures a film-base patch on the reference scan,
applies the reference-to-scan exposure time ratio before inversion and maps
positive values using fixed profile parameters. The evaluator writes 16-bit
TIFFs using the existing export encoder. The app uses the same fixed conversion with its bundled native and web LibRaw adapters.

With LibRaw and ExifTool available, bundle the evaluator and use an existing
output directory. Supply the normalized patch coordinates in the decoded
reference image followed by the reference RAW and any photos to develop.
If the frame list is omitted, the evaluator develops the reference image.

```sh
profile_dir=$(mktemp -d)
pnpm exec esbuild scripts/evaluate-film-profile.ts --bundle --platform=node \
  --format=esm --outfile="$profile_dir/evaluate-film-profile.mjs"
node "$profile_dir/evaluate-film-profile.mjs" /path/to/dcraw_emu \
  "$profile_dir" 0.02 0.5 /path/to/reference.CR3 /path/to/frame.CR3
```

The evaluator reports the reference metadata and per-frame compensation,
rejects incompatible scan settings and preserves existing output files.

## Opening saved rolls

The saved frame list initializes the film strip. Only the selected scan is
loaded into the editor. Saved JPEG previews appear immediately, and previews
for linked scans without JPEGs render in the background. Saving the project
reuses up-to-date previews already available to the editor.
