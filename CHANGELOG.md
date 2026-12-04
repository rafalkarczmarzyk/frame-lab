# Changelog

## Unreleased

- Enable RAW import on the Netlify-hosted web app by serving the required cross-origin isolation headers.

- Choose Emulsion, Dark, or Light in Settings. The desktop Appearance menu changes the same saved preference.
- Show or hide the film roll from the desktop View menu. FrameLab remembers the choice.

- Import camera RAW files through LibRaw on desktop and in the browser, with full-resolution RAW export. Browser and desktop support depends on the bundled decoder.

- Use the FrameLab macOS app icon for the Linux AppImage and the built-in composer graphic.

- Choose which settings to copy in two columns grouped by sidebar section. Select all, clear the selection, or skip inversion calibration. Pasting applies only the selected settings to the destination photo.
- Show a disk icon on film roll thumbnails with saved edits, followed by an asterisk when there are unsaved changes.

- Reset a photo’s color, tone, and inversion sliders or clear all its edits from separate buttons at the bottom of the photo tools. Both actions require confirmation.
- Import and export portable photo edits from the desktop File menu.

- Reopen recently opened photos from the desktop File menu and clear the list with Clear Recent.

- Preview straightening by rotating the photo under a level frame while cropping.

- Show a rule-of-thirds grid while cropping and allow 0.01 steps in the Reference Exponent field.

- Show which horizontal and vertical photo flips are active in Orientation.
- Recalculate saved neutral spots when applying a new analysis area.

- Mark unsaved photo edits in the film roll and confirm before discarding them. Inversion is set independently per photo.
- Save and restore photo edits in portable FrameLab files or browser storage. Save from the toolbar, desktop File menu, or keyboard shortcuts, with a confirmation after saving.
- Save or discard unsaved changes when closing photos, and clear a photo’s saved edits with confirmation.
- Choose where to store photo edits and open FrameLab’s photo edits folder directly from desktop Settings.
- Save edits after cropping, including crops that extend beyond the scan. Crop defaults to the photo’s original aspect ratio.
- Clear the sampled skin-tone or neutral marker when temperature or tint is changed manually or reset.
- Show the film roll as soon as the first photo opens.
- Skip photos that are already open when adding files to a roll. Dropping an open photo on the viewport selects its existing frame.

- Use Input Levels to override automatic black and white points and adjust midtone gamma on a single input histogram. The preview and full-resolution export share the same settings.

- Inspect the default negative analysis area or move, resize, and rotate a custom selection independently of the export crop. Apply the selection to update the preview and export calibration.

- Fine-tune negative inversion with Red Ratio and Blue Ratio, or calibrate both from two neutral areas. Ratio adjustments are included in color presets. Older app versions may reject presets saved with the new controls.
- Show the latest sample for each picker, display sampling errors over the photo, and keep the current framing when revealing the film edge. Sample narrow film borders and reject film-base readings that would crush the positive's shadows.

- Use the FrameLab wordmark on the film canister and Film Base amber for the default canister label and primary interface accent. Use the same brand mark at all web header widths.

- Undo and redo edits per photo from the toolbar, keyboard shortcuts, or the desktop Edit menu.
- Set the number of undo steps per photo in desktop Settings.
- Label the Histogram RGB toggle and give the toolbar zoom slider the same space with or without a photo.

- Toggle a translucent RGB histogram over the photo to inspect the scan, positive, and per-channel clipping while adjusting it.
- Put Navigator above Photo info in the photo sidebar.

- Give developed negatives deeper shadows and preserve color through highlight compression using a shared luminance curve.
- Adjust temperature and tint separately for shadows and highlights in the Color by tone panel.

- Preserve camera RGB during CR3 negative conversion to prevent black-and-blue previews and exports on affected scans.

- Show the decoded scan while the developed preview is loading.

- Cancel obsolete linear RAW decoding when switching frames or cancelling a roll export.

- Write TIFF metadata tags in standard order and count all ZIP records toward the desktop export size limit.

- Show the first imported frame while film roll thumbnails finish in the background.

- Show cached developed previews when revisiting recent frames and load full CR3 detail only when zoom needs it. Render single-frame export files on demand.

- Keep imported CR3 sources available for the session and reuse their known RAW dimensions when revisiting frames.

- Save, apply, manage, import, and export color presets. Desktop stores each preset as a JSON file in the FrameLab presets folder.
- Keep film roll thumbnails in sync with frame edits and inversion, including edits made before the roll appears.
- Close individual photos from the film roll and see which thumbnails are loading or updating.
- Prevent bright fringes from the photo background at fractional zoom and draw film roll selection outlines outside the image.

- Copy and paste color, tone, and reference exponent settings between frames from the film roll or sidebar.

- Extend Reference Exponent to 5 on the slider and 12 in the numeric field.

- Edit slider values directly in Tone, Color, Inversion, JPEG export, and the Navigator using typed values, arrow buttons, or vertical dragging.
- Reset the current frame’s Inversion, Color, or Tone adjustments from the bottom of each panel.
- Show the developed positive directly in the color negative process.
- Sample the unexposed film edge to calibrate inversion for the current frame, and use Clear sample to return to automatic calibration.
- Sample a skin tone to adjust temperature and tint. The film base, neutral, and skin tone pickers stay active for repeated sampling and update the positive after each sample.

- Add a per-frame Reference Exponent for inversion contrast and order the editor panels as Inversion, Color, and Tone.

- Show developed previews in the film roll with each frame’s saved crop and adjustments.

- Group labeled orientation controls under Rotate and Flip, with a separate Reset button.
- Add icons to the crop controls, neutral picker, and Inversion panel.
- Add a None process for viewing and exporting scans without inversion or color and tone adjustments.
- Render embedded CR3 previews at the full RAW dimensions so the frame stays in place when detail loads.
- Double-click a slider thumb to restore its default value.
- Leave a small margin around photos in Fit view.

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
