# Image processing pipeline

The [README diagram](../README.md#image-processing-pipeline) shows pixel
processing order. The sidebar groups settings by editing task.

## Inputs and outputs

Camera RAW is decoded by LibRaw through the platform adapter. JPEG and PNG
are decoded through the browser image decoder. The shared renderer works on
linear RGB16 with optional alpha. The ordinary preview has a working resolution,
and RAW can load a full-resolution preview for close inspection. Export reads
the original at full resolution and uses the same pixel renderer as the
developed preview. Auto calibration uses the working-resolution decode for
preview, RAW detail, thumbnails and export. Explicit analysis overrides Auto.

For RAW frames, the embedded JPEG provides an immediate preview. When
Negative Conversion is off, **RAW Decoder** can match midtone brightness
to a verified camera JPEG and add a separate manual **Baseline Exposure**.
Its optional **Contrast** fits a monotonic luminance curve after estimating
the exposure offset and rejects curves that fail to improve held-out samples.
**Color** estimates bounded channel gains and saturation. It compares the
result on held-out patches and avoids worsening neutral color when enough
neutral samples are available. Brightness is enabled by default, while
Contrast and Color can be enabled independently.
The working-resolution RAW determines the match used at all output sizes.
Missing or unreliable references contribute 0 EV. The **Scan** histogram
continues to measure before this adjustment.

## Modules

| Module              | Settings and effect                                                                                                                                                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Negative Conversion | Film base, Analysis area and neutral spots establish calibration. Reference Exponent and Red/Blue Ratios shape the linear positive. Conversion Type currently selects Color Negative. Fresh imports start with conversion disabled and pass linear source values to the remaining modules. |
| Input Levels        | Automatic or manual black/white points normalize luminance. Midtone gamma (neutral at 1) shapes the result after vignette gain. Bypassing the module uses Auto and neutral gamma with the same inversion calibration.                                                                      |
| Vignette Correction | The exposed frame bounds define a center and corner radius in source coordinates. Amount (0–4 EV) sets full gain. Start and full-strength radii are percentages of that corner radius. The gain is applied after black/white normalization and before gamma.                               |
| Color               | Temperature and Tint affect channel gains before luminance measurement. Saturation affects chroma after luminance mapping.                                                                                                                                                                 |
| Tone                | Exposure scales luminance before black/white normalization. Contrast, Highlights, Shadows, Whites and Blacks shape the later tonal response.                                                                                                                                               |
| Color by tone       | Shadow and highlight temperature and tint shift RGB while preserving luminance.                                                                                                                                                                                                            |
| Orientation         | Quarter turns and reflections transform the displayed axes of the frame.                                                                                                                                                                                                                   |
| Crop                | The source-space rectangle, aspect ratio and straightening angle define the output geometry. Reset restores the full frame with Original proportions.                                                                                                                                      |
| Metadata            | Optional camera, lens, film, author and capture date are embedded as export metadata.                                                                                                                                                                                                      |
| Export              | TIFF uses 16-bit RGB and optional ZIP compression. PNG and JPEG use 8-bit output. JPEG has a quality setting. A roll exports one file per frame in a ZIP.                                                                                                                                  |

The renderer prepares inversion and output transfer curves, color gains, and
tone controls before a single pass through the pixels. It converts the result
to sRGB before applying output geometry. The viewport, navigator and export
share the source-to-oriented crop calculation. Export rounds dimensions to
whole pixels and keeps straight crops aligned to the pixel grid. The RGB histogram reads decoded linear pixels for **Scan** and
rendered sRGB pixels for **Positive** or **Edited scan**, before orientation
or crop. The histogram in **Input Levels** instead measures luminance after
exposure and before normalization.

PNG preserves source alpha. JPEG and TIFF composite transparent source pixels
over white. Crop padding outside the source remains black in all three formats.

## Default module states

A new frame starts with every module off. The first changed setting activates
its adjustment module. Crop activates when a changed crop is applied.
The first applied sample or metadata edit can also activate its module. After
an explicit switch change, later setting edits preserve that switch state.
Pasting settings enables every module targeted by the paste.

## Storage and compatibility

RAW Decoder saves the selected matching controls and manual baseline EV.
Automatic coefficients are derived again from the same source and verified
embedded reference when the frame opens.

Version 1 of the `.framelab` edit format stores per-frame settings, source-space
geometry, optional vignette values and optional disabled module IDs. Metadata
has its own enabled flag. New saves include the disabled module list. An optional auto-enable list
records which disabled modules can still activate on first edit. A missing list means all modules
in that list are enabled by default. Metadata uses its separate flag. The
conversion value is Color Negative. Readers that predate an optional field
can reject it. Color presets
contain color and tone settings, separately from the frame's edit file.

The schemas and the shared renderer are the technical references for validation
and numeric behavior. See [photo-edits.ts](../packages/core/src/photo-edits.ts),
[photo-modules.ts](../packages/core/src/photo-modules.ts) and
[color-negative.ts](../packages/core/src/color-negative.ts).
