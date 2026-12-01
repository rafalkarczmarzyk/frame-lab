import { useCallback, useEffect, useRef, useState } from 'react';
import { createId } from '@/lib/create-id';
import { loadPhoto, type LoadedPhoto } from './load-photo';
import { removeSessionFrame, type PhotoRollState } from './session-state';
import { photoThumbnail } from './photo-thumbnail';

export function usePhotoSession() {
  const [session, setSession] = useState<PhotoRollState>({ items: [], activeId: null });
  const state = useRef(session);
  const [photo, setPhoto] = useState<LoadedPhoto | null>(null);
  const currentPhoto = useRef<LoadedPhoto | null>(null);
  const resources = useRef(new Set<LoadedPhoto>());
  const thumbnails = useRef(new Set<string>());
  const generation = useRef(0);
  const busy = useRef(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState('');
  const commit = useCallback((next: PhotoRollState) => {
    state.current = next;
    setSession(next);
  }, []);
  const showPhoto = useCallback((loaded: LoadedPhoto | null) => {
    if (loaded) resources.current.add(loaded);
    currentPhoto.current = loaded;
    setPhoto(loaded);
  }, []);
  const previewReady = useCallback((loaded: LoadedPhoto) => {
    if (currentPhoto.current === loaded) setPreviewLoading(false);
  }, []);
  const openFiles = useCallback(
    async (files: readonly File[]) => {
      if (!files.length) return;
      if (busy.current) {
        setError(
          'Please wait for the current import to finish before adding more photos.',
        );
        return;
      }
      // A drop need not move focus. Commit numeric drafts before the document
      // changes, so a focused field cannot display the previous photo's value.
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
      busy.current = true;
      const token = ++generation.current;
      setError('');
      setPreviewLoading(true);
      setProgress({ done: 0, total: files.length });
      let activated = false;
      const failures: string[] = [];
      try {
        // Give the progress indicator a frame before parsing and decoding.
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve()),
        );
        for (const [index, file] of files.entries()) {
          if (generation.current !== token) break;
          let loaded: LoadedPhoto | undefined;
          let thumbnailUrl: string | undefined;
          try {
            loaded = await loadPhoto(file, { snapshotSource: true });
            if (generation.current !== token) break;
            thumbnailUrl = await photoThumbnail(loaded);
            if (generation.current !== token) break;
            const id = createId();
            const item = {
              id,
              file: loaded.sourceFile,
              photo: loaded.document.photo,
              thumbnailUrl,
            };
            thumbnails.current.add(thumbnailUrl);
            thumbnailUrl = undefined;
            commit({
              ...state.current,
              items: [...state.current.items, item],
              activeId: activated ? state.current.activeId : id,
            });
            if (!activated) {
              setPreviewLoading(true);
              showPhoto(loaded);
              loaded = undefined;
              activated = true;
            }
          } catch (cause) {
            failures.push(
              `${file.name}: ${cause instanceof Error ? cause.message : 'Could not open photo.'}`,
            );
          } finally {
            loaded?.dispose();
            if (thumbnailUrl) URL.revokeObjectURL(thumbnailUrl);
          }
          if (generation.current === token)
            setProgress({
              done: index + 1,
              total: files.length,
            });
        }
      } finally {
        if (generation.current === token) {
          busy.current = false;
          setProgress(null);
          setError(failures.join('\n'));
          if (!activated) setPreviewLoading(false);
        }
      }
    },
    [commit, showPhoto],
  );

  const selectPhoto = useCallback(
    async (id: string) => {
      if (
        busy.current ||
        (state.current.activeId === id && currentPhoto.current)
      )
        return;
      const item = state.current.items.find((item) => item.id === id);
      if (!item) return;
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
      busy.current = true;
      const token = ++generation.current;
      setProgress({ done: 0, total: 1 });
      setPreviewLoading(true);
      setError('');
      try {
        const loaded = await loadPhoto(item.file);
        if (token !== generation.current) {
          loaded.dispose();
          return;
        }
        commit({ ...state.current, activeId: id });
        showPhoto(loaded);
      } catch (cause) {
        if (token === generation.current) {
          setPreviewLoading(false);
          setError(
            cause instanceof Error ? cause.message : 'Could not open photo.',
          );
        }
      } finally {
        if (token === generation.current) {
          busy.current = false;
          setProgress(null);
        }
      }
    },
    [commit, showPhoto],
  );

  const cancelImport = useCallback(() => {
    generation.current++;
    busy.current = false;
    setProgress(null);
    setPreviewLoading(false);
  }, []);
  const closePhoto = useCallback(() => {
    if (busy.current || !state.current.activeId) return;
    const next = removeSessionFrame(state.current, state.current.activeId);
    commit(next);
    showPhoto(null);
    setPreviewLoading(false);
    setError('');
    if (next.activeId) void selectPhoto(next.activeId);
  }, [commit, selectPhoto, showPhoto]);
  const disposeRoll = useCallback(() => {
    cancelImport();
    commit({ items: [], activeId: null });
    showPhoto(null);
    setError('');
  }, [cancelImport, commit, showPhoto]);

  useEffect(() => {
    for (const loaded of resources.current) {
      if (loaded !== photo && loaded !== currentPhoto.current) {
        loaded.dispose();
        resources.current.delete(loaded);
      }
    }
    // Imports may append a thumbnail before an effect from the preceding render
    // runs. Use the committed ref so that effect cannot revoke a newer item.
    const retained = new Set(
      state.current.items.map((item) => item.thumbnailUrl),
    );
    for (const url of thumbnails.current) {
      if (!retained.has(url)) {
        URL.revokeObjectURL(url);
        thumbnails.current.delete(url);
      }
    }
  }, [photo, session.items]);
  useEffect(
    () => () => {
      generation.current++;
      for (const loaded of resources.current) loaded.dispose();
      resources.current.clear();
      for (const url of thumbnails.current) URL.revokeObjectURL(url);
      thumbnails.current.clear();
    },
    [],
  );

  return {
    session,
    photo,
    progress,
    previewLoading,
    error,
    setError,
    openFiles,
    selectPhoto,
    closePhoto,
    disposeRoll,
    cancelImport,
    previewReady,
  };
}
