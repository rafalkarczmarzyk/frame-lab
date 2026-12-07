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

On desktop, **View → Show Film Roll** toggles the strip below the photo.
FrameLab remembers the choice and keeps the selected photo and its edits open.

A thumbnail dims while its updated image is being prepared. The spinner
disappears when the new image is ready.

FrameLab decodes camera RAW files locally with LibRaw on desktop and in the
browser. Supported cameras and RAW variants depend on the decoder build.
The current file limits are 100 MB, 50 megapixels and 16,384 pixels per edge.
Canon CR3 can open with its embedded preview and load more detail when you zoom
in. FrameLab keeps a copy of the RAW source for the open session.

In **Crop**, changing **Angle** rotates the photo beneath the frame and
its rule-of-thirds grid. Select **Done** to keep the crop you see inside
the frame. In **Analysis area**, the outline rotates over the stationary
photo.

## Matching the camera RAW preview

For RAW files, open **RAW Decoder**. **Match Embedded JPEG** enables the selected **Brightness**, **Contrast** and **Color**
corrections from a reliable embedded camera JPEG. Contrast and Color are optional and take effect when the fit improves the
comparison. Brightness is selected by default.
**Baseline Exposure** adds a manual offset to the RAW before the regular
editing tools. The same settings apply to preview and export. Negative
Conversion bypasses these settings.

## Bypassing a processing module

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

When pasting settings, FrameLab enables each module that receives a selected
setting. Copying from a frame with **Negative Conversion** off leaves its
conversion settings unchecked by default. You can select them explicitly.

## Correcting vignetting

Open **Vignette Correction** on an inverted photo and select **Set Frame
Bounds**. Fit the outline to the exposed part of the full scan. Drag inside
the outline to move it, drag a handle to resize it, or drag just outside an
edge to rotate it. If part of the frame is missing, extend the outline beyond
the scan to estimate the original frame center. Select **Apply**.

Use **Amount** to set the maximum brightening from 0 to 4 EV. **Start Radius**
sets where the brightening begins and **Full Strength Radius** sets where
it reaches the selected amount. Radii are percentages of the distance from
the frame center to a corner. The defaults are 50% and 100%. Turn on **Show
Guides** to see the center and the two colored rings. Drag the turquoise
**Start Radius** or the yellow **Full Strength Radius** ring on the photo.
Drag the diagonal slider between them to change **Amount**. The strip at the bottom of the photo shows both radii and the current amount in EV.

The correction follows the original frame through crop, rotation and flips,
including in exported images. Saving photo edits preserves the bounds and
all three slider values. Earlier versions of FrameLab reject `.framelab`
files containing vignette settings.

## Choosing an appearance

Open **Settings → Appearance → Theme** and choose **Emulsion**, **Dark** or
**Light**. Select **Save** to apply the choice. Desktop also offers the same
themes in the **Appearance** menu, where a selection applies immediately.
FrameLab remembers the theme for the current desktop or browser profile.

## Checking for a new version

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
