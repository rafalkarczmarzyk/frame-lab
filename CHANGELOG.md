# Changelog

## Unreleased

- Add a per-frame Reference Exponent for inversion contrast and order the editor panels as Inversion, Color, and Tone.

- Show developed previews in the film roll with each frame’s saved crop and adjustments.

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
