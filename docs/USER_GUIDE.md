# Develop a roll

When no roll is open, choose **Create roll** or **Open roll…**. Drop scans
anywhere on the start screen or use **Choose files…** to start a new roll
with those scans. **Settings** and **User guide** are below **Recent rolls**.
**Continue editing** highlights the last roll you
opened, with a grid of all available frame thumbnails. If the history only
records recent activity, the card shows the most recent roll with the label
**Last opened or saved**. **Recent rolls** lists
saved roll projects by recent activity, including the highlighted roll. Each
card uses a grid of available 3:2 thumbnails. Both sections show the scan
count when the project metadata is available. Use
**Open roll** on a card or remove the entry from the history. Use
**Recent rolls → … → Clear Recent** to clear the history. You can also find
rolls in **File → Open Recent** and manage the history in **Settings**.
FrameLab removes entries when it detects their files are missing. If the
browser can no longer access a file, choose **Locate file…** to select it again.

1. Choose **Create roll** and select a **Film profile**. Use **Add scans** or drop RAW, JPEG or PNG scans into the workspace. A roll can contain a single scan.
2. In **Calibration**, choose **Default** for a matching setup or **Custom** to sample
   a separate scan of unexposed film. Drop it into the reference area or choose **Open reference scan**.
   Pick a clean patch away from markings and perforations, then choose **Apply to roll**.
   The sampled calibration is stored in the roll when you save it. FrameLab
   keeps a local copy of the reference scan. In **Calibration**, click the thumbnail
   to resample it or choose **Remove calibration** to delete the local copy.
   The original file stays in its original location.
3. Review the positives and their filenames in the setup grid. Choose **Open roll** to return to the
   main photo workspace with the roll loaded. Use the film strip, photo canvas,
   orientation, crop and export tools as usual. The roll profile supplies shared inversion. You can adjust color,
   tone, levels and vignette on individual frames before exporting.
4. Choose an export format in the main workspace. Export a
   positive or create a ZIP of frames. When
   frames are unavailable, FrameLab lists them and asks before saving a
   partial roll. Choose **TIFF · 16-bit** for further editing in Lightroom.

If scans are already open, **Create roll** starts with those scans and their
geometry. You can drop more scans directly into the roll setup in the main window.

## Film base calibration

Use the same film stock, camera, lens, aperture, ISO and scan light. Exposure
time may vary for camera RAW. FrameLab uses the reference and frame EXIF to
normalize the scan before turning it into a positive. A missing EXIF value
needed for compensation leaves the exposure unchanged and adds a notice to the
frame. A detected setup mismatch requires a compatible calibration. A RAW
calibration and a JPEG/PNG calibration are specific to their input paths.

Kodak ColorPlus 200 includes a provisional reference measured on a Canon EOS RP
with the RF 100 mm macro lens at ISO 100, f/8 and 1/100 s. Use it with the same
scan light and setup. In **Roll settings → Calibration**, choose **Custom**
for a different setup. Custom calibrations are stored with their rolls.

FrameLab can estimate a shared starting level for a new roll with a supported
profile. In **Roll settings → Starting brightness**, choose **Estimate starting brightness**
to recalculate it from compatible scans. The progress bar shows how many
available scans have been checked. Choose **Clear estimate** to reset the result.
After opening the roll, use **Negative Conversion → Frame brightness** to
adjust each frame. Negative EV darkens the positive.

## Save and reopen

Saved edit files and rolls embed 3:2 JPEG previews of the developed
image. Roll projects include previews for as many frames as the roll file size
limit allows. A portrait image fits
inside the preview with side bars. Recent cards use
these saved previews when available or generate them from accessible source scans.
Files with embedded previews use format
version 2 and require a FrameLab build with version 2 support. FrameLab
continues to open version 1 files.

After **Open roll**, use **Save roll** or the regular save shortcut to save the
whole roll. FrameLab records each frame’s current geometry and export metadata
and manual corrections in the roll file alongside its profile and calibration.
Use **Add scans → Roll settings** or click the cassette to open
the full-window roll setup. It reuses the editor’s thumbnails and keeps them visible while new development
settings render in the background. Click
the cassette under **Roll color** to choose one of 15 label colors. The roll saves the chosen color.
Roll and film development settings are in collapsible sidebar sections. Drop scans into the scrollable frame grid or use the **Add scans** tile at the end of the grid.
The cancel and apply controls stay at the bottom of the sidebar. **Apply roll settings** returns to the editor with the updated roll.
Use the main photo workspace for individual frame adjustments. Opening a saved roll
lists all its frames immediately. FrameLab opens the selected scan first
and prepares missing thumbnails in the background. Saving includes ready
JPEG previews that fit within the roll file size limit.
After the first desktop save, the save shortcut updates the same project file.
Change **Roll name** and save to rename that file and update the recent entry.
If the new filename already exists, choose another roll name. On the web,
saving a renamed project downloads it under the new name and updates its
recent entry.

While a roll is open, **Add scans** and dropping scans onto the workspace add
frames to that roll with its current film profile and calibration. **Remove
from roll** on a film-strip thumbnail asks for confirmation before removing
the frame and its edits from the roll. The original scan stays on disk.
Use **Undo** to restore a removed frame with its edits and position. Undo and
redo follow the order of frame edits, scan imports and roll settings changes.
History lasts while the roll is open. **Apply roll settings** updates the open
roll. Choose **Save roll** to write the changes to disk. You can
add scans again after removing the last frame. Use **Close roll** beside the save icon in the toolbar, or **Close roll…** in the **Add scans** menu, to return to the start screen. If the roll has unsaved changes, FrameLab asks whether to save or discard them before closing.
The same command is available in **File → Close roll**. **File → Roll settings** opens the roll settings.

Use **Copy settings** in the sidebar or the frame actions on the film strip
to select corrections from a frame. Use **Paste settings** on another frame.
You can copy Temperature, Tint, Saturation, tone, frame brightness, levels
and vignette. For sampled color, Copy settings transfers the calculated
Temperature and Tint values. The sample location stays with its original frame.
Select **Frame bounds** in the vignette group to copy its outline as well.
Pasting changes only the selected corrections and can be undone in one step.

Saving a roll writes a `.framelab-roll.json` file with the ordered frames,
geometry and a copy of the active film profile and calibration. Keep the original scans. Select **Add scans → Open roll** to reopen a
roll. On desktop, the roll dialogs start in `Rolls` beside the FrameLab
configuration, normally `~/FrameLab/Rolls`. Rolls saved in this folder can
reopen the selected originals from their saved locations. Portable rolls
can reopen originals beside or below the roll file’s folder. On the web, saving
downloads the roll file. For moved or missing scans, use **Locate folder**
or **Locate files**. If multiple files match, use **Locate scan** on the
individual frame.

To bring over an old `.framelab` sidecar, select the matching frame in the main editor and choose **File →**
**Import old geometry and metadata**. FrameLab checks that the sidecar belongs
to that original and imports the crop, orientation and export metadata. Color
and tone use the active roll profile. The sidecar stays available for use in a
compatible older FrameLab version.
