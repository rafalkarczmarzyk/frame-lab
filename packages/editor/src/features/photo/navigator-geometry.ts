export type Size = { width: number; height: number };
export type View = { scale: number; x: number; y: number };
export const zoomLevels = [0.25, 0.33, 0.5, 0.67, 1, 1.5, 2, 3, 4, 8];
export function fitScale(photo: Size, viewport: Size, fitMargin = 0) {
  const margin = Math.min(fitMargin, viewport.width / 10, viewport.height / 10);
  return Math.min(
    1,
    (viewport.width - margin * 2) / photo.width,
    (viewport.height - margin * 2) / photo.height,
  );
}
export const minimumScale = (photo: Size, viewport: Size, fitMargin = 0) =>
  Math.min(0.25, fitScale(photo, viewport, fitMargin));
/** Manual zoom uses whole percentage points; Fit keeps its exact scale. */
export const manualMinimumScale = (photo: Size, viewport: Size, fitMargin = 0) =>
  Math.ceil(minimumScale(photo, viewport, fitMargin) * 100 - 1e-9) / 100;
export const roundManualScale = (
  scale: number,
  photo: Size,
  viewport: Size,
  fitMargin = 0,
) =>
  Math.max(
    manualMinimumScale(photo, viewport, fitMargin),
    Math.min(8, Math.round(scale * 100 + 1e-9) / 100),
  );
export function constrainView(
  view: View,
  photo: Size,
  viewport: Size,
  panMargin = 0,
): View {
  const axis = (offset: number, image: number, available: number) => {
    const center = (available - image) / 2;
    const min = image <= available ? center : available - image;
    const max = image <= available ? center : 0;
    const margin = Math.min(image, available) * panMargin;
    return Math.max(min - margin, Math.min(max + margin, offset));
  };
  return {
    scale: view.scale,
    x: axis(view.x, photo.width * view.scale, viewport.width),
    y: axis(view.y, photo.height * view.scale, viewport.height),
  };
}
export function zoomView(
  view: View,
  scale: number,
  photo: Size,
  viewport: Size,
  anchor = { x: viewport.width / 2, y: viewport.height / 2 },
  panMargin = 0,
  fitMargin = 0,
): View {
  scale = Math.max(minimumScale(photo, viewport, fitMargin), Math.min(8, scale));
  return constrainView(
    {
      scale,
      x: anchor.x - ((anchor.x - view.x) / view.scale) * scale,
      y: anchor.y - ((anchor.y - view.y) / view.scale) * scale,
    },
    photo,
    viewport,
    panMargin,
  );
}
export function visiblePhoto(view: View, photo: Size, viewport: Size) {
  const x = Math.max(0, -view.x / view.scale);
  const y = Math.max(0, -view.y / view.scale);
  return {
    x,
    y,
    width: Math.min(photo.width, (viewport.width - view.x) / view.scale) - x,
    height: Math.min(photo.height, (viewport.height - view.y) / view.scale) - y,
  };
}
