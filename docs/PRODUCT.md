# FrameLab

FrameLab is a local digital darkroom for color negatives. The web and desktop
apps use the same English interface. A roll project groups the original scans,
a film profile and a calibration for the scanning setup.

## Workflow

1. Choose **Create roll** on the start screen, choose a film and add RAW, JPEG or PNG scans to the project. A roll can contain a single scan.
2. Use the default calibration for a matching setup or sample unexposed film from
   a separate reference scan. The active calibration is saved with the roll.
3. Review the developed positives in the setup grid. **Open roll** loads the frames
   in the main photo workspace, with its canvas, film strip, geometry and export.
   The roll uses shared inversion with optional per-frame color, tone and vignette adjustments.
   While a roll is active, **Add scans** and the film strip edit its frame list.
4. Save the roll project. Export a frame or all frames as a ZIP. The 16-bit TIFF
   is intended for further editing in Lightroom Classic. JPEG and PNG are
   available in 8-bit.

The first candidate is Kodak ColorPlus 200. It requires a calibration for the
input and scanning setup. It is labelled as a preview profile while color and
tone are evaluated on known ColorPlus 200 material. Scan exposure is corrected
before inversion on compatible RAW files using EXIF from the scanning camera.
The film profile renders colors and tones consistently across frames, including
the color of the photographed light.
