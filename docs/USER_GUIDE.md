# Inspecting a photo roll

[Open the FrameLab web app](https://framelabapp.netlify.app/) to follow this guide in your browser.

1. Choose **Add photos** and select RAW, JPEG, or PNG scans. You can also drop files
   on the viewport.
2. Click a thumbnail in the film roll to change frames. Add more files at any
   time after the current import finishes.
3. Zoom with the toolbar or Navigator. Pan the photo using the Navigator
   overview, the middle mouse button, or Space and drag. Choose **Fit** to
   center the whole frame. Each frame keeps its own view while the session is open.
4. Hover over a thumbnail or focus it with the keyboard to reveal its close
   button in the upper-right corner. Use **Photo actions** to close the
   selected frame or dispose of the roll.

**View → Show Film Roll** toggles the strip below the photo.
FrameLab remembers the choice and keeps the selected photo and its edits open.

**File → Open Recent** lists up to ten successfully opened photos.
Use **Clear Recent** to clear the list. In the browser, the list lasts
until you reload or close the tab, and **File → Close** closes the current roll
with the usual confirmation.

A thumbnail dims while its updated image is being prepared. The spinner
disappears when the new image is ready.

FrameLab decodes camera RAW files locally with LibRaw on desktop and in the
browser. Supported cameras and RAW variants depend on the decoder build.
The current file limits are 100 MB, 50 megapixels and 16,384 pixels per edge.
RAW files with a readable embedded raster preview can display it immediately and load more detail when you zoom
in. FrameLab keeps a copy of the RAW source for the open session.

In **Crop**, changing **Angle** rotates the photo beneath the frame and
its rule-of-thirds grid. Select **Done** to keep the crop you see inside
the frame. In **Analysis area**, the outline rotates over the stationary
photo.

## Matching the camera RAW preview

For RAW files, open **RAW Decoder**. **Match Embedded Preview** jointly
adjusts brightness, contrast and color using the camera’s embedded raster preview.
For JPEG previews, the switch is labeled **Match Embedded JPEG**. The
automatic fit keeps adjustments that improve the comparison. **Baseline
Exposure** adds a manual offset to the RAW before the regular editing tools.
The same settings apply to preview and export, before Negative Conversion
and other edits. When developing a negative, FrameLab limits the color
correction to protect the RAW channel values used for automatic levels.
Turn off matching to keep only your manual Baseline Exposure.
If a saved `.framelab` file has no matching setting, reopening it leaves matching off,
while newly imported RAW frames start with matching enabled.

When FrameLab can read the embedded raster, **Compare with Embedded Preview**
shows that image on the left and the rendered RAW on the right, with the same
crop, orientation, and zoom. For JPEG previews the switch reads **Compare with
Embedded JPG**. The RAW side uses **Match
Embedded JPEG** and **Baseline Exposure** settings and bypasses the other
image adjustments, including Negative Conversion. **JPG** and **RAW** labels
identify each side.
Drag the split left or right to change how much of each image is visible.
The handle appears when you hover over the split, drag it, or focus it with
the keyboard. Use the arrow keys to move it. The **Preview Only** banner names the active comparison. Use **Close comparison** to return to the edited preview.
Comparison does not affect exports.

## Sample locations

FrameLab saves the location of each picked sample and the boundaries of a custom
analysis area. It resamples those locations when the input to the module changes,
including after changes in **RAW Decoder**. If a location becomes unusable,
FrameLab keeps it and shows the automatic or neutral fallback. Changing a
sample-controlled ratio, temperature, or tint manually replaces the associated
sample with manual controls.

While a sample picker is active and the preview zoom is below 200%, a loupe
magnifies the area under the pointer. The center marker shows where the next
click will sample. The loupe also shows the exposed scan edge when you pick
the film base.

Applying a color preset can replace a saved color sample or a pair of neutral
spots. FrameLab asks for confirmation before replacing either sample. Use Undo
to restore the sample after applying the preset.

Older edit files with sample coordinates reopen using those locations. A legacy
film-base value without coordinates falls back to **Auto**.

## Bypassing a processing module

After **Negative Conversion**, use **Orientation** to rotate or flip the scan
and **Crop** to trim its edges before adjusting color and tone.
**Copy settings** lists these groups in the same order.

New photos start with all modules off. The first edit or applied sample turns
on its module. Crop turns on when you apply a changed crop. Opening a picker
without applying a sample leaves the switch as it was.

Turning off a module after use preserves its settings. You can continue
editing the correction while it is off and use the header switch to restore
its effect. Switch states apply to preview and export and are saved with the
frame edits.

New photos open with **Negative Conversion** off. Enable it for a negative
and choose **Color Negative** under **Conversion Type**. Turning the module
off keeps the selected conversion and its values. Other enabled modules
continue working on the source image. **Input Levels** off uses automatic black and white
points and neutral gamma. **Metadata** controls optional metadata in
exported files.

**Copy settings** includes orientation, crop, RAW Decoder, Negative Conversion,
Input Levels, Vignette Correction, Color, Tone, Color by tone, and reusable
export metadata. Settings in disabled modules start unchecked and can be
selected explicitly. Pasting enables each module that receives settings.
RAW Decoder settings apply only to RAW targets. Sample locations, settings
controlled by samples, the analysis area, and capture time stay with their
original photo.

## Correcting vignetting

Open **Vignette Correction** on an inverted photo and select **Set Frame
Bounds**. Fit the outline to the exposed part of the full scan. Drag inside
the outline to move it, drag a handle to resize it, or drag just outside an
edge to rotate it. If part of the frame is missing, extend the outline beyond
the scan to estimate the original frame center. Select **Apply**.

Use **Amount** to darken the edges down to −4 EV or brighten them up to +4 EV.
The midpoint is **0 EV**, which leaves brightness unchanged. **Start Radius**
sets where the correction begins and **Full Strength Radius** sets where
it reaches the selected amount. Radii are percentages of the distance from
the frame center to a corner. The defaults are 50% and 100%.

Turn on **Show Guides** to see the center and the two colored rings. Drag the
turquoise **Start Radius** or the yellow **Full Strength Radius** ring on the
photo. The hollow handle on the diagonal slider adjusts **Amount**. The strip
at the bottom shows both radii and the amount. Select **Hide guides** above
the photo to turn the guides off.

The correction follows the original frame through crop, rotation and flips,
including in exported images. Saving photo edits preserves the bounds and all
three slider values. Older FrameLab versions may reject files with vignette
settings. Readers that only support brightening reject negative amounts.

## Choosing an appearance

Open **Settings → Appearance → Theme** and choose **Emulsion**, **Dark** or
**Light**. Select **Save** to apply the choice. A selection in the
**Appearance** menu applies immediately. FrameLab remembers the choice for
the current profile and uses Emulsion when there is no saved preference.

## Checking for a new version

On the web, choose **FrameLab → Check for Updates…** to check the published
build. Save your work and reload the tab to load an available update.

The desktop app checks GitHub Releases when it opens. If a newer version is
available, **Open release** takes you to the downloads. You can turn the check
off in **Settings → On startup → Check for updates at startup**.
Use **Check for Updates…** in the application menu to check at any time.

## Saving photo edits

Use the disk icon or **Cmd/Ctrl+S** to save the active photo's edits. Use
**Cmd/Ctrl+Shift+S** to save all changed photos in the roll. Desktop also
offers both actions in **File**. An asterisk (`*`) on a thumbnail marks unsaved
changes. Closing a photo or the roll offers to keep editing, save, or
discard changes.

On desktop, **Settings → Editing → Edit storage** chooses the FrameLab
folder or a companion file next to the photo, such as
`scan.CR3.framelab`. FrameLab looks in the preferred location first and
tries the other when there is no file there. **Open FrameLab folder**
opens the global edit files in the system file manager. In the browser,
saved edits are local to the current profile. Use **Download edits…** and
**Import edits…** in the photo edit actions menu to transfer a
`.framelab` file with its source photo.

Use **Clear all edits…** in the photo edit actions menu or desktop
**Edit** to reset the active photo and remove its saved edits. The
confirmation lists the saved locations. Undo can restore the edits
in the session, and **Save edits** saves them again.

## Exporting images

Choose the format under **Export settings** in the sidebar. For JPG, you
can also set the JPEG quality there. Click the main **Export** button to
save the current positive, or choose **Export all** from the adjacent
menu to save the roll as a ZIP with one image per frame.

Export renders from the full-resolution source on demand and applies each
frame's crop, corrections and orientation. For RAW files, the exported
dimensions before cropping follow the RAW decoder's output and can differ
from the nominal dimensions reported by file managers. Source metadata
is not copied and the original files remain unchanged.

PNG preserves transparency. JPEG and TIFF fill transparent areas of the scan
with white. Any crop area outside the scan is black.
