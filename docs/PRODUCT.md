# FrameLab

FrameLab is a web and Electron desktop application for digitally developing
color negatives. Photos are processed locally. The interface is English.

## First iteration

- Import JPEG or PNG scans individually or in batches and append to the current roll.
- On macOS, import Canon CR3 files using the system RAW decoder for the preview.
- Automatically preview a color negative as a positive. Use **Negative / Positive**
  to compare against the original scan.
- Adjust tone and color per frame, or sample a neutral area on the positive.
- Inspect and switch frames using the film roll. Keep each frame's zoom and
  pan in memory for the session.
- Show a disabled **Export · Coming soon** action.

## Intended workflow

1. Import CR3 files from the Canon EOS R6 Mark II.
2. Automatically convert the whole roll.
3. Correct individual frames.
4. Export 16-bit TIFF files for Lightroom Classic.

Roll calibration, orientation, metadata editing, and file output are planned for later
iterations.
