# FrameLab

FrameLab is a web and Electron desktop application for digitally developing
color negatives. Photos are processed locally. The interface is English.

## First iteration

- Import RAW (including Canon CR3), JPEG, and PNG individually or in batches and
  append them to the current roll.
- Automatically preview a color negative as a positive. Optionally sample the
  unexposed film edge in **Inversion** to calibrate the current frame.
- Open **Analysis area** in **Inversion** to inspect the part of the scan used
  for automatic calibration. Move, resize, or rotate the selection and select
  **Apply** to update the calibration, including any saved neutral spots.
  The export crop is edited separately.
- Use **Input Levels** to adjust the black point, midtone gamma, or white point
  on one track. Black and white can return to Auto independently. The histogram
  shows luminance across the full scan on a fixed logarithmic input scale.
- Choose **None** in **Inversion** to view and export a frame without
  inversion or color and tone adjustments. Crop and orientation still apply.
- Fine-tune the inversion with **Red Ratio** and **Blue Ratio**, or use
  **Pick neutral spots** to sample two neutral areas of different brightness
  on the positive. The sampled balance applies to the selected frame.
  Reopen a picker to see its most recent sample. The film-base picker reveals
  the film edge while keeping the current zoom and pan.
- Adjust tone and color per frame, or sample a neutral area on the positive.
- Use **Color by tone** to adjust temperature and tint separately for shadows
  and highlights.
- Use **Vignette Correction** to brighten the edges of an exposed frame. Set
  its bounds on the full scan, then adjust the strength and radii with optional
  guides. The correction stays centered on the same part of the scan in the
  preview and export, including after cropping or changing orientation.
- Rotate or flip individual frames and reset to the source orientation.
  Active flip buttons indicate the reflected axes in the displayed frame.
- Undo and redo edits to the selected frame from the toolbar, keyboard
  shortcuts, or desktop **Edit** menu. Use Cmd+Z and Cmd+Shift+Z on macOS,
  or Ctrl+Z and Ctrl+Shift+Z (also Ctrl+Y) on Windows and Linux.
  History is per frame and lasts for the session. A slider gesture, crop
  confirmation, or preset application each creates one step. Desktop
  **Settings → Editing** retains 100 steps per frame by default (1–1000).
- Save and restore per-photo edits with portable `.framelab` files or browser storage.
  On desktop, import and export these files from **File**.
- On desktop, reopen one of the ten most recent photos from **File → Open Recent**.
  **Clear Recent** removes the history from the app profile.
- At the bottom of the photo tools, **Reset color and tone sliders** restores
  the slider defaults, including the inversion ratios. **Clear all edits**
  clears the active photo’s full edit and removes its saved corrections. Both
  actions ask for confirmation.
- Inspect and switch frames using the film roll. Keep each frame's zoom and
  pan in memory for the session.
- Toggle **Histogram RGB** in the toolbar to see RGB distribution over the
  photo. **Scan** measures the linear preview before inversion and
  **Positive** measures the developed preview. With Inversion disabled in
  Color Negative mode, **Edited scan** measures the corrected scan.
  The chart samples the full preview and reports both channel limits.
- Export a frame as 16-bit TIFF, 8-bit PNG, or 8-bit JPEG, or save the full
  roll as a ZIP containing one developed image per frame.

## Intended workflow

1. Import CR3 files from the Canon EOS R6 Mark II.
2. Automatically convert the whole roll.
3. Correct individual frames.
4. Export a frame or the full roll as 16-bit TIFF, PNG, or JPEG, with the
   selected orientation and image corrections applied. TIFF is intended for
   further editing in Lightroom Classic.

Roll calibration is planned for a later iteration. Export can embed user-entered
analog metadata. Source metadata stays with the original files.
