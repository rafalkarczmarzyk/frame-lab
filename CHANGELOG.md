# Changelog

## Unreleased

## [0.4.0-beta] - 2026-12-30

### Added

- Create, save and reopen film rolls with a shared film profile, calibration and per-frame edits. Review positives in a grid before opening the roll in the editor.
- Start a roll by choosing or dropping scans on the start screen. Continue editing the last opened roll or open another project from Recent rolls, with its previews, scan count and cassette color.
- Develop Kodak ColorPlus 200 with a default calibration or sample an unexposed area from a reference scan. Estimate starting brightness for the roll, compensate for shutter-time differences in compatible RAW scans, and fine-tune brightness per frame.
- Open Roll settings from the cassette or File menu. Rename saved projects and choose from 15 cassette colors.
- Save 3:2 JPEG previews with roll projects so recent rolls and the film strip can show developed frames before their originals are decoded. Relink moved or missing originals by selecting a folder or individual scans.

### Changed

- Add scans and remove frames directly in the open roll. A shared history covers roll settings, scan imports, frame removal and frame edits. Copy selected color, tone, brightness, levels and vignette adjustments between frames.
- Preserve the active frame and reuse thumbnails when returning from Roll settings. Show developed thumbnails during frame changes and progress during multi-scan imports, brightness measurement and ZIP exports. Confirm before saving a partial ZIP when scans are missing.
- Ask before closing a roll with unsaved changes. Open Settings and the User guide from the start screen, and clear recent history from the Recent rolls menu.
- Lighten the start screen background in the Light theme.

### Fixed

- Include Temperature and Tint in Copy settings for frames with sampled color. Pasting applies the calculated values.
- Show the Navigator preview when a developed frame is ready, including when opening a saved roll.

### Compatibility

- Save edits in a `.framelab-roll.json` project and keep the original scans. Projects with embedded previews use format version 2 and require a build that supports it. FrameLab still opens version 1 projects.
- Import crop, orientation and export metadata from a matching legacy `.framelab` sidecar through **File → Import old geometry and metadata**. The roll profile supplies the starting color and tone. Keep the sidecar if you need to reopen the previous edits in an older build.

## [0.3.1-beta] - 2026-12-27

### Fixed

- Prevent embedded preview color matching from making some RAW negatives render almost black with blue speckles.

## [0.3.0-beta] - 2026-12-16

### Added

- Open recently imported photos from the current browser tab, check for a new web build, and toggle full screen from the application menu.

### Changed

- Align web application menus with desktop commands, including direct theme selection, a persistent Film Roll toggle, and a Close command for the current roll.
- Use Emulsion as the default theme when no theme preference is saved.

### Fixed

- Preserve finer shadow gradients in 16-bit TIFF exports.
- Warn before applying a color preset that replaces sampled color or neutral spots.
- Keep slider gestures from requesting full-resolution RAW detail below the zoom threshold.
- Keep the Navigator from briefly showing the previous photo's crop when switching frames.
- Provide raster versions of the FrameLab favicon for browsers and link previews.

## [0.2.0-beta] - 2026-12-08

### Added

- Magnify the area under the pointer while sampling a photo below 200% zoom.
- Match RAW preview and export brightness, contrast, and color to an embedded RAW preview, with a manual baseline exposure control and a draggable split preview comparing the embedded raster with RAW decoder output. Apply RAW decoder corrections before negative conversion and other edits.
- Bypass processing modules per frame from the sidebar while retaining their settings. Switch states apply to previews and exports and are saved with the edits. Earlier versions reject edit files with disabled-module settings.
- Darken or brighten the edges of a frame by up to 4 EV using manually defined exposure bounds, two draggable radius guides, and a centered Amount slider. Hide the guides from the photo viewport or the sidebar. The correction stays aligned with the scan through crop and orientation changes and applies to exports.
- Save vignette settings in `.framelab` edit files. Earlier versions reject edit files that contain vignette settings.

### Changed

- Copy settings across editing modules, including geometry, input levels, vignette correction, RAW Decoder, and reusable metadata. Pasting enables the modules that receive settings.
- Open older RAW edit files with embedded-preview matching off when no value was saved. New saves record the RAW Decoder settings explicitly.
- Recompute picked photo samples and analysis areas from their saved locations when the input changes. Older edit files with saved coordinates are migrated on load. Earlier versions cannot read edit files containing the new sample fields.
- Place Orientation and Crop after Negative Conversion in the sidebar and Copy settings so you can prepare the frame before adjusting color and tone.
- Open Crop by default in the photo sidebar.
- Show what each sidebar module switch does on hover or keyboard focus.
- Start new frames with modules off. The first edit or applied sample enables an unused module. A manual switch change preserves the chosen state during later edits. Choose the negative conversion algorithm under Conversion Type. Saved edits record disabled modules. Files without that list open with those modules enabled.
- Rebalance the Emulsion theme palette for clearer separation between sidebar sections and control groups.

### Fixed

- Prevent workspace notification shadows from being clipped.
- Use consistent sample controls in Negative Conversion and Color, with the two Color pickers centered in equal columns.
- Use consistent spacing between sections in the photo sidebar.
- Prevent text selection while dragging the RAW comparison divider.
- Allow JPG and PNG import over LAN HTTP and explain the secure-origin requirement for web RAW import.
- Preserve inversion calibration when Input Levels is disabled.
- Use the preview calibration source for full-resolution RAW previews and exports.
- Keep the other vignette radius fixed when moving either guide or sidebar slider.
- Clear stale sample markers when the pasted color balance changes.
- Match the preview background in JPEG and TIFF exports of transparent scans and preserve transparency in PNG.
- Match the orientation of embedded previews to portrait RAWs and preserve their aspect ratio in the workspace.

## [0.1.2-beta] - 2026-12-05

### Fixed

- Replace the original film-frame icon with the FrameLab monogram throughout the app.
- Bundle LibRaw with the desktop app, including the Visual C++ runtime required by the portable executable and the codec libraries required by AppImage.

### Changed

- Group application commands in a separate web menu bar above the editing tools.
- Use the official FrameLab icon and wordmark on the empty photo canvas and About screen.
- Update the About screen with a new photograph and tagline.
- Free up space on the toolbar by showing the histogram as an icon with a tooltip.

## [0.1.1-beta] - 2026-12-04

### Changed

- Check for newer releases at desktop startup and link to available downloads. Check manually from the application menu or disable startup checks in Settings.
- Mark published builds as Latest on GitHub, including beta releases.

## [0.1.0-beta] - 2026-12-04

### Added

- Open camera RAW, JPEG, and PNG in the browser or desktop app. LibRaw supports full-resolution RAW export, with browser RAW processing enabled on the hosted web app.
- Develop color negatives using a movable analysis area, film-base or neutral sampling, red and blue ratios, and Input Levels with separate black and white points and midtone gamma.
- Inspect RGB clipping and refine shadows and highlights independently. Crop, straighten, rotate, and flip frames, then export individual images or a roll ZIP.
- Save and restore per-photo edits with portable `.framelab` files, keep separate undo histories, and copy selected settings between frames. Color presets can be saved, imported, and exported.
- Reopen recent photos on desktop, choose where to save edits, and hide the film roll from the View menu.
- Choose Emulsion, Dark, or Light in Settings or from the desktop Appearance menu.

### Changed

- Show embedded RAW previews while full detail loads, cancel obsolete decoding, and keep film roll thumbnails in sync with edits.
- Package desktop builds for macOS Apple Silicon, Windows x64, and Linux x64. The macOS installer uses FrameLab branding.

### Compatibility

- New inversion controls are included in color presets. Older builds may reject presets that use them.

## [0.0.1-alpha] - 2026-12-02

- Bootstrap FrameLab from FrameNote with shared web and Electron entry points.
- Import JPEG and PNG into a local photo roll, switch frames, and inspect them
  using the inherited Navigator, Fit, zoom and pan controls.
- Add FrameLab branding.
- Use the FrameLab Icon Composer artwork for the macOS app icon.
- Open Canon CR3 photos in the macOS desktop app using the system RAW decoder.
- Show embedded CR3 previews immediately and load full detail for the active
  frame in the background. Cache recent previews for faster navigation.
- Use native LibRaw to load full CR3 previews on macOS, with a system decoder fallback.
- Automatically invert color negative scans, with a Negative / Positive preview switch.
- Add per-frame tone and color adjustments, with a neutral color picker and live preview.
- Rotate and flip individual frames with matching orientation in the viewport,
  Navigator, and roll.
- Export developed frames as 16-bit TIFF, 8-bit PNG, or 8-bit JPEG; export a
  complete roll as a ZIP archive.
- Add lossless ZIP compression for TIFF and show the encoded frame size in Export settings.
- Crop and straighten individual frames with aspect ratios and draggable handles.
  Apply the saved crop to the preview and exported images.
- Load full RAW detail after the quick CR3 preview and base 100% zoom on RAW dimensions.
- Use the full viewport and allow limited panning past the image edges.
- Suggest analog cameras, lenses, and films in the Metadata panel, with local recent entries.
- Embed per-frame camera, lens, film, author, capture time, and film ISO metadata in TIFF, JPG, and PNG exports.
