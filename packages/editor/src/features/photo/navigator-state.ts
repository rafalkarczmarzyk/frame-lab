import {
  constrainView,
  roundManualScale,
  fitScale,
  zoomView,
  type Size,
  type View,
} from './navigator-geometry';
import {
  originalOrientation,
  orientedSize,
  orientPoint,
  unorientPoint,
  type PhotoOrientation,
} from '../../../../core/src/photo-orientation';
export type ZoomSetting = 'fit' | number;
export interface NavigatorState {
  setting: ZoomSetting;
  previous: ZoomSetting;
  manualStart: { setting: ZoomSetting; scale: number } | null;
  view: View;
  photo: Size;
  viewport: Size;
  fitMargin: number;
}
const sameScale = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(1, a, b);
const resolve = (setting: ZoomSetting, state: NavigatorState) =>
  setting === 'fit'
    ? fitScale(state.photo, state.viewport, state.fitMargin)
    : setting;
export function initialNavigatorState(
  photo: Size,
  viewport: Size,
  fitMargin = 0,
): NavigatorState {
  return {
    setting: 'fit',
    previous: 1,
    manualStart: null,
    photo,
    viewport,
    fitMargin,
    view: constrainView(
      { scale: fitScale(photo, viewport, fitMargin), x: 0, y: 0 },
      photo,
      viewport,
    ),
  };
}
export function finishZoom(state: NavigatorState): NavigatorState {
  if (!state.manualStart) return state;
  const unchanged = sameScale(state.view.scale, state.manualStart.scale);
  return {
    ...state,
    manualStart: null,
    setting: unchanged ? state.manualStart.setting : state.view.scale,
    previous: unchanged ? state.previous : state.manualStart.setting,
  };
}
export function changeZoom(
  state: NavigatorState,
  setting: ZoomSetting,
  manual = false,
  anchor?: { x: number; y: number },
  panMargin = 0,
): NavigatorState {
  if (!manual) state = finishZoom(state);
  const requested = resolve(setting, state);
  if (
    manual &&
    state.setting === 'fit' &&
    requested <= state.view.scale &&
    state.view.scale <
      roundManualScale(
        state.view.scale,
        state.photo,
        state.viewport,
        state.fitMargin,
      )
  )
    return state;
  const view = zoomView(
    state.view,
    manual
      ? roundManualScale(
          requested,
          state.photo,
          state.viewport,
          state.fitMargin,
        )
      : requested,
    state.photo,
    state.viewport,
    anchor,
    panMargin,
    state.fitMargin,
  );
  if (manual) {
    if (sameScale(view.scale, state.view.scale)) return state;
    return {
      ...state,
      view,
      setting: view.scale,
      manualStart: state.manualStart ?? {
        setting: state.setting,
        scale: state.view.scale,
      },
    };
  }
  const next = setting === 'fit' ? 'fit' : view.scale;
  if (setting === 'fit' && panMargin) {
    const centered = constrainView(
      {
        ...view,
        x: (state.viewport.width - state.photo.width * view.scale) / 2,
        y: (state.viewport.height - state.photo.height * view.scale) / 2,
      },
      state.photo,
      state.viewport,
    );
    return {
      ...state,
      setting: 'fit',
      previous: state.setting === 'fit' ? state.previous : state.setting,
      view: centered,
    };
  }
  if (state.setting === next) return state;
  return { ...state, setting: next, previous: state.setting, view };
}
export function toggleZoom(state: NavigatorState): NavigatorState {
  state = finishZoom(state);
  const view = zoomView(
    state.view,
    state.previous === 'fit'
      ? resolve(state.previous, state)
      : roundManualScale(
          state.previous,
          state.photo,
          state.viewport,
          state.fitMargin,
        ),
    state.photo,
    state.viewport,
    undefined,
    0,
    state.fitMargin,
  );
  return {
    ...state,
    setting: state.previous === 'fit' ? 'fit' : view.scale,
    previous: state.setting,
    view,
  };
}
export function panView(
  state: NavigatorState,
  x: number,
  y: number,
  panMargin = 0,
): NavigatorState {
  state = finishZoom(state);
  return {
    ...state,
    view: constrainView(
      { ...state.view, x, y },
      state.photo,
      state.viewport,
      panMargin,
    ),
  };
}
export function resizeNavigator(
  state: NavigatorState,
  photo: Size,
  viewport: Size,
  previousOrientation = originalOrientation,
  orientation = originalOrientation,
  preservePixelScale = false,
): NavigatorState {
  state = finishZoom(state);
  const resolutionScale = preservePixelScale
    ? 1
    : orientedSize(state.photo, previousOrientation).width /
      orientedSize(photo, orientation).width;
  const center = orientPoint(
    unorientPoint(
      {
        x:
          (state.viewport.width / 2 - state.view.x) /
          (state.view.scale * state.photo.width),
        y:
          (state.viewport.height / 2 - state.view.y) /
          (state.view.scale * state.photo.height),
      },
      previousOrientation,
    ),
    orientation,
  );
  const next = { ...state, photo, viewport };
  const view = zoomView(
    state.view,
    next.setting === 'fit'
      ? resolve(next.setting, next)
      : roundManualScale(
          next.setting * resolutionScale,
          photo,
          viewport,
          next.fitMargin,
        ),
    photo,
    viewport,
    undefined,
    0,
    next.fitMargin,
  );
  const positioned = constrainView(
    {
      ...view,
      x: viewport.width / 2 - center.x * photo.width * view.scale,
      y: viewport.height / 2 - center.y * photo.height * view.scale,
    },
    photo,
    viewport,
  );
  return {
    ...next,
    setting: next.setting === 'fit' ? 'fit' : view.scale,
    previous:
      next.previous === 'fit' || resolutionScale === 1
        ? next.previous
        : roundManualScale(
            next.previous * resolutionScale,
            photo,
            viewport,
            next.fitMargin,
          ),
    view:
      next.setting === 'fit'
        ? constrainView({ ...view, x: 0, y: 0 }, photo, viewport)
        : positioned,
  };
}

/** Session-only view state. Never passed to the document, presets or edit history. */
export class NavigatorSession {
  private readonly panMargin: number;
  private readonly fitMargin: number;

  constructor(panMargin = 0, fitMargin = 0) {
    this.panMargin = panMargin;
    this.fitMargin = fitMargin;
  }

  private entries = new Map<string, NavigatorState>();
  private orientations = new Map<string, PhotoOrientation>();
  private key = '';
  private snapshot: NavigatorState | null = null;
  private listeners = new Set<() => void>();
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getSnapshot = () => this.snapshot;
  configure(
    key: string,
    photo: Size,
    viewport: Size,
    liveKeys?: readonly string[],
    orientation = originalOrientation,
    preservePixelScale = false,
  ) {
    const previousOrientation =
      this.orientations.get(key) ?? originalOrientation;
    if (
      key === this.key &&
      this.snapshot &&
      this.snapshot.photo.width === photo.width &&
      this.snapshot.photo.height === photo.height &&
      this.snapshot.viewport.width === viewport.width &&
      this.snapshot.viewport.height === viewport.height &&
      previousOrientation.quarterTurns === orientation.quarterTurns &&
      previousOrientation.mirrored === orientation.mirrored
    ) {
      this.prune(liveKeys);
      return;
    }
    this.finish();
    this.key = key;
    this.orientations.set(key, orientation);
    const prior = this.entries.get(key);
    this.publish(
      prior
        ? resizeNavigator(
            prior,
            photo,
            viewport,
            previousOrientation,
            orientation,
            preservePixelScale,
          )
        : initialNavigatorState(photo, viewport, this.fitMargin),
    );
    this.prune(liveKeys);
  }
  retain = (keys?: readonly string[]) => this.prune(keys);
  private prune(keys?: readonly string[]) {
    if (keys)
      for (const key of this.entries.keys())
        if (key !== this.key && !keys.includes(key)) {
          this.entries.delete(key);
          this.orientations.delete(key);
        }
  }
  private publish(state: NavigatorState) {
    this.entries.set(this.key, state);
    this.snapshot = state;
    this.listeners.forEach((listener) => listener());
  }
  finish = () => {
    if (this.snapshot?.manualStart) this.publish(finishZoom(this.snapshot));
  };
  zoom = (
    setting: ZoomSetting,
    manual = false,
    anchor?: { x: number; y: number },
  ) => {
    if (this.snapshot)
      this.publish(
        changeZoom(this.snapshot, setting, manual, anchor, this.panMargin),
      );
  };
  toggle = () => {
    if (this.snapshot) this.publish(toggleZoom(this.snapshot));
  };
  pan = (x: number, y: number) => {
    if (this.snapshot)
      this.publish(panView(this.snapshot, x, y, this.panMargin));
  };
}
