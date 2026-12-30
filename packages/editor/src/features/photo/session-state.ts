import type { FrameEdits } from './use-frame-edits';
import type { PhotoEditStorage } from './photo-edit-storage';
import type { ImageDimensions, Photo } from '../../../../core/src/document';
import type { PhotoOrientation } from '../../../../core/src/photo-orientation';
import type { SessionDocument } from './session-document';

export interface PhotoFrame {
  id: string;
  file: File;
  photo: Photo;
  thumbnailUrl: string;
  orientation?: PhotoOrientation;
}
export interface SessionPhoto extends PhotoFrame {
  editor: SessionDocument;
}
export interface NegativeRollFrame extends PhotoFrame {
  rollFrameId?: string;
  resolveSource?: () => Promise<File>;
  sourceIdentity?: string;
  editStorage?: PhotoEditStorage;
  savedEdits?: FrameEdits;
  mayHaveTransparency?: boolean;
  thumbnailFailed?: boolean;
  rawDimensions?: ImageDimensions;
}
export interface PhotoRollState {
  items: PhotoFrame[];
  activeId: string | null;
}
export interface PhotoSessionState extends PhotoRollState {
  items: SessionPhoto[];
  empty: { id: string; editor: SessionDocument };
}

export function removeSessionFrame<T extends PhotoRollState>(
  state: T,
  id: string,
): T {
  const index = state.items.findIndex((item) => item.id === id);
  if (index < 0) return state;
  const items = state.items.filter((item) => item.id !== id);
  return {
    ...state,
    items,
    activeId:
      state.activeId === id
        ? (items[Math.min(index, items.length - 1)]?.id ?? null)
        : state.activeId,
  };
}

export function activeDocument(state: PhotoSessionState) {
  return (
    state.items.find((item) => item.id === state.activeId)?.editor ??
    state.empty.editor
  );
}

export function updateSessionDocument(
  state: PhotoSessionState,
  update: (document: SessionDocument) => SessionDocument,
): PhotoSessionState {
  if (!state.activeId)
    return {
      ...state,
      empty: { ...state.empty, editor: update(state.empty.editor) },
    };
  return {
    ...state,
    items: state.items.map((item) =>
      item.id === state.activeId
        ? { ...item, editor: update(item.editor) }
        : item,
    ),
  };
}

export function setPhotoDocument(
  state: PhotoSessionState,
  id: string,
  editor: SessionDocument,
): PhotoSessionState {
  const exists = state.items.some((item) => item.id === id);
  return {
    ...state,
    items: state.items.map((item) =>
      item.id === id ? { ...item, editor } : item,
    ),
    empty:
      !exists && state.empty.id === id
        ? { ...state.empty, editor }
        : state.empty,
  };
}

export function removeSessionPhoto(
  state: PhotoSessionState,
  id: string,
): PhotoSessionState {
  const removed = state.items.find((item) => item.id === id);
  if (!removed) return state;
  const next = removeSessionFrame(state, id);
  return next.items.length
    ? next
    : {
        ...next,
        empty: { id: removed.id, editor: removed.editor },
      };
}
