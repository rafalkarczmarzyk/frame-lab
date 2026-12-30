import {
  confirmedRollFrame,
  confirmRollFrame,
  type ConfirmedFrame,
} from '../roll/confirmed-roll';
import { emptyFrame } from './use-frame-edits';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isRawSource,
  loadPhoto,
  markRawSource,
  type LoadedPhoto,
} from './load-photo';
import { removeSessionFrame, type NegativeRollFrame } from './session-state';
import { createPhotoEditStorage } from './photo-edit-storage';
import { photoThumbnail } from './photo-thumbnail';
import { readRawEmbeddedPreview, readRawInfo } from './raw-embedded-preview';
import { imageType } from './metadata';
import { validateFileSize } from './limits';
import { platform, type RollSource } from '@/lib/platform';
import type {
  RollProject,
  RollProjectFrame,
} from '../../../../core/src/roll-project';
import {
  combinedBrightness,
  prepareRollFrame,
  readRollSource,
} from '../roll/roll-source';

const previewCacheLimit = 160 * 1024 * 1024;

function rollFrameEdits(frame: RollProjectFrame, film: string) {
  return {
    ...emptyFrame,
    adjustments: frame.adjustments ?? emptyFrame.adjustments,
    disabledModules:
      frame.disabledModules ??
      emptyFrame.disabledModules?.filter(
        (module) =>
          module !== 'inversion' &&
          (module !== 'orientation' || !frame.orientation) &&
          (module !== 'crop' || !frame.crop),
      ),
    orientation: frame.orientation,
    ...(frame.crop
      ? { crop: { ...frame.crop, proportion: 'free', swapped: false } }
      : {}),
    metadata: frame.metadata ?? {
      enabled: true,
      film,
      camera: '',
      lens: '',
      author: '',
      capturedAt: '',
    },
  };
}

function previewBytes(photo: LoadedPhoto) {
  const { width, height } = photo.document.photo.dimensions;
  const preview = photo.previewImage;
  return 4 * (width * height + (preview ? preview.width * preview.height : 0));
}

async function loadEmbeddedPreview(
  file: File,
  identifyDimensions: boolean,
  knownDimensions?: LoadedPhoto['rawDimensions'],
): Promise<LoadedPhoto | undefined> {
  if (!platform().decodeRawPhoto) return;
  const reference = await readRawEmbeddedPreview(file);
  if (!reference) return;
  const loaded = await loadPhoto(reference.image, { preview: false }).catch(
    () => undefined,
  );
  if (!loaded) return;
  let rawDimensions = knownDimensions;
  if (identifyDimensions && !rawDimensions) {
    rawDimensions = await readRawInfo(file);
    if (!rawDimensions) {
      loaded.dispose();
      return;
    }
  }
  markRawSource(file);
  return {
    ...loaded,
    embeddedPreview: true,
    embeddedPreviewType: reference.sourceType,
    rawDimensions,
    sourceFile: file,
    document: {
      ...loaded.document,
      photo: {
        ...loaded.document.photo,
        name: file.name,
        byteLength: file.size,
      },
    },
  };
}

export function usePhotoSession(reportNotice: (message: string) => void) {
  const [session, setSession] = useState<{
    items: NegativeRollFrame[];
    activeId: string | null;
  }>({
    items: [],
    activeId: null,
  });
  const state = useRef(session);
  const [photo, setPhoto] = useState<LoadedPhoto | null>(null);
  const currentPhoto = useRef<LoadedPhoto | null>(null);
  const resources = useRef(new Set<LoadedPhoto>());
  const cache = useRef(new Map<string, LoadedPhoto>());
  const thumbnails = useRef(new Set<string>());
  const generation = useRef(0);
  const selection = useRef(0);
  const requested = useRef<string | null>(null);
  const [pendingPhotoId, setPendingPhotoId] = useState<string>();
  const selectionWork = useRef(Promise.resolve());
  const detailRequest = useRef<LoadedPhoto | null>(null);
  const failedDetails = useRef(new WeakSet<LoadedPhoto>());
  const [detailLoading, setDetailLoading] = useState<LoadedPhoto | null>(null);
  const busy = useRef(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState('');
  const commit = useCallback((next: typeof session) => {
    const ids = new Set(next.items.map(({ id }) => id));
    for (const item of state.current.items) {
      if (!ids.has(item.id)) item.editStorage?.release();
    }
    state.current = next;
    setSession(next);
  }, []);
  const showPhoto = useCallback((loaded: LoadedPhoto | null) => {
    if (loaded) resources.current.add(loaded);
    currentPhoto.current = loaded;
    setPhoto(loaded);
  }, []);
  const previewReady = useCallback((loaded: LoadedPhoto) => {
    if (!requested.current && currentPhoto.current === loaded)
      setPreviewLoading(false);
  }, []);
  const showFrame = useCallback(
    (id: string, loaded: LoadedPhoto) => {
      setPendingPhotoId(undefined);
      cache.current.delete(id);
      cache.current.set(id, loaded);
      let bytes = 0;
      for (const photo of cache.current.values()) bytes += previewBytes(photo);
      for (const [key, photo] of cache.current) {
        if (
          key === id ||
          (bytes <= previewCacheLimit && cache.current.size <= 3)
        )
          break;
        cache.current.delete(key);
        bytes -= previewBytes(photo);
      }
      commit({
        items: state.current.items.map((item) =>
          item.id === id
            ? {
                ...item,
                photo: loaded.document.photo,
                rawDimensions: loaded.rawDimensions,
              }
            : item,
        ),
        activeId: id,
      });
      showPhoto(loaded);
    },
    [commit, showPhoto],
  );

  const selectPhoto = useCallback(
    (id: string) => {
      const item = state.current.items.find((item) => item.id === id);
      if (!item || requested.current === id) return;
      if (
        !requested.current &&
        state.current.activeId === id &&
        currentPhoto.current
      )
        return;
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
      const token = ++selection.current;
      requested.current = null;
      setError('');
      if (state.current.activeId === id && currentPhoto.current) {
        setPendingPhotoId(undefined);
        setPreviewLoading(false);
        return;
      }
      setPreviewLoading(true);
      const cached = cache.current.get(id);
      if (cached) {
        showFrame(id, cached);
        return;
      }
      requested.current = id;
      setPendingPhotoId(id);
      selectionWork.current = selectionWork.current.then(async () => {
        if (token !== selection.current) return;
        try {
          const source = item.resolveSource
            ? await item.resolveSource()
            : item.file;
          if (token !== selection.current) return;
          const embedded = isRawSource(source)
            ? await loadEmbeddedPreview(source, true, item.rawDimensions)
            : undefined;
          if (token !== selection.current) {
            embedded?.dispose();
            return;
          }
          const loaded = embedded ?? (await loadPhoto(source));
          if (token !== selection.current) {
            loaded.dispose();
            return;
          }
          if (item.resolveSource) {
            const binding = confirmedRollFrame(source);
            if (binding) confirmRollFrame(loaded.sourceFile, binding);
            const editStorage = createPhotoEditStorage(
              source,
              loaded.sourceFile,
              false,
            );
            const sourceIdentity = await editStorage
              .identity()
              .catch(() => undefined);
            if (token !== selection.current) {
              editStorage.release();
              loaded.dispose();
              return;
            }
            commit({
              ...state.current,
              items: state.current.items.map((frame) =>
                frame.id === id
                  ? {
                      ...frame,
                      file: loaded.sourceFile,
                      resolveSource: undefined,
                      sourceIdentity,
                      editStorage,
                    }
                  : frame,
              ),
            });
          }
          requested.current = null;
          showFrame(id, loaded);
        } catch (cause) {
          if (token !== selection.current) return;
          requested.current = null;
          setPendingPhotoId(undefined);
          setPreviewLoading(false);
          setError(
            `${item.file.name}: ${cause instanceof Error ? cause.message : 'Could not open photo.'}`,
          );
        }
      });
    },
    [commit, showFrame],
  );

  const openProjectFrames = useCallback(
    (
      project: RollProject,
      sources: ReadonlyMap<string, RollSource>,
      previous?: {
        sources: ReadonlyMap<string, RollSource>;
        developmentChanged: boolean;
      },
    ) => {
      const existing = new Map(
        previous
          ? state.current.items.map((item) => [item.rollFrameId, item])
          : [],
      );
      const items = project.frames.map((frame): NegativeRollFrame => {
        const current = existing.get(frame.id);
        const source = sources.get(frame.id);
        const resolveSource = async () => {
          if (!source)
            throw Error(
              `Locate ${frame.source.name} before opening this frame.`,
            );
          const file = await readRollSource(source);
          confirmRollFrame(file, await prepareRollFrame(project, frame, file));
          return file;
        };
        if (current && previous?.sources.get(frame.id) === source) {
          if (current.resolveSource) return { ...current, resolveSource };
          const binding = confirmedRollFrame(current.file);
          if (
            binding &&
            previous?.developmentChanged &&
            project.profile &&
            project.calibration
          )
            confirmRollFrame(current.file, {
              ...binding,
              conversion: {
                ...binding.conversion,
                profile: project.profile,
                calibration: project.calibration,
                exposureOffset: project.exposureOffset,
                brightness: combinedBrightness(project),
              },
            });
          return current;
        }
        if (current) {
          current.editStorage?.release();
          cache.current.delete(current.id);
        }
        return {
          id: current?.id ?? frame.id,
          rollFrameId: frame.id,
          file: new File([], frame.source.name, {
            lastModified: frame.source.lastModified,
          }),
          photo: {
            name: frame.source.name,
            byteLength: frame.source.size,
            mimeType: /\.png$/iu.test(frame.source.name)
              ? 'image/png'
              : 'image/jpeg',
            dimensions: { width: 1, height: 1 },
            metadata: [],
          },
          savedEdits: rollFrameEdits(frame, project.profile?.film ?? ''),
          thumbnailUrl: '',
          resolveSource,
        };
      });
      const previousActiveId = state.current.activeId;
      const retained = items.find(({ id }) => id === previousActiveId);
      if (retained && !retained.resolveSource) {
        commit({ items, activeId: retained.id });
        return;
      }
      showPhoto(null);
      commit({ items, activeId: null });
      const next = retained ?? items[0];
      if (next) void selectPhoto(next.id);
    },
    [commit, selectPhoto, showPhoto],
  );

  const requestPhotoDetail = useCallback(
    async (preview: LoadedPhoto) => {
      const id = state.current.activeId;
      if (
        !id ||
        !preview.embeddedPreview ||
        preview !== currentPhoto.current ||
        requested.current ||
        detailRequest.current ||
        failedDetails.current.has(preview)
      )
        return;
      const token = selection.current;
      const isCurrent = () =>
        token === selection.current && preview === currentPhoto.current;
      detailRequest.current = preview;
      setDetailLoading(preview);
      try {
        const loaded = await loadPhoto(preview.sourceFile);
        if (isCurrent())
          showFrame(id, { ...loaded, rawDimensions: preview.rawDimensions });
        else loaded.dispose();
      } catch {
        if (isCurrent()) {
          failedDetails.current.add(preview);
          setError(
            `${preview.sourceFile.name}: Could not load full RAW detail.`,
          );
        }
      } finally {
        detailRequest.current = null;
        setDetailLoading(null);
      }
    },
    [showFrame],
  );

  const openFiles = useCallback(
    async (
      files: readonly File[],
      origin: 'picker' | 'drop',
      rollImport: {
        prepare(file: File): Promise<ConfirmedFrame>;
        added(file: File, frame: ConfirmedFrame): void;
      },
    ) => {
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
      const initialSelection = selection.current;
      setError('');
      setPreviewLoading(true);
      setProgress({ done: 0, total: files.length });
      let activated = false;
      let duplicateToSelect: string | undefined;
      const duplicates: string[] = [];
      const failures: string[] = [];
      try {
        // Give the progress indicator a frame before parsing and decoding.
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve()),
        );
        for (const [index, file] of files.entries()) {
          if (generation.current !== token) break;
          let loaded: LoadedPhoto | undefined;
          let unclaimedStorage:
            ReturnType<typeof createPhotoEditStorage> | undefined;
          try {
            const isRaw =
              !!platform().decodeRawPhoto &&
              !imageType(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
            let source = file;
            if (isRaw) {
              validateFileSize(file.size);
              const bytes = await file.arrayBuffer();
              if (generation.current !== token) break;
              source = new File([bytes], file.name, {
                type: file.type,
                lastModified: file.lastModified,
              });
            }
            if (isRaw) {
              loaded = await loadEmbeddedPreview(
                source,
                !activated && initialSelection === selection.current,
              );
            }
            if (!loaded && generation.current === token) {
              // Keep full-decode fallback behind the requested preview.
              let pending = selectionWork.current;
              await pending;
              while (
                pending !== selectionWork.current &&
                generation.current === token
              ) {
                pending = selectionWork.current;
                await pending;
              }
              if (generation.current === token)
                loaded = await loadPhoto(source, { snapshotSource: !isRaw });
            }
            if (!loaded) break;
            if (generation.current !== token) break;
            const editStorage = createPhotoEditStorage(
              file,
              loaded.sourceFile,
              false,
            );
            unclaimedStorage = editStorage;
            const sourceIdentity = await editStorage.identity();
            if (generation.current !== token) break;

            const existing = state.current.items.find(
              (frame) => frame.sourceIdentity === sourceIdentity,
            );
            if (existing) {
              if (origin === 'drop') duplicateToSelect ??= existing.id;
              duplicates.push(file.name);
              continue;
            }

            const confirmed = await rollImport.prepare(file);
            if (generation.current !== token) break;
            confirmRollFrame(loaded.sourceFile, confirmed);
            const savedEdits = rollFrameEdits(
              confirmed.frame,
              confirmed.conversion.profile.film,
            );
            const id = confirmed.frame.id;
            const item = {
              id,
              rollFrameId: confirmed.frame.id,
              sourceIdentity,
              editStorage,
              savedEdits,
              file: loaded.sourceFile,
              photo: loaded.document.photo,
              rawDimensions: loaded.rawDimensions,
              mayHaveTransparency: loaded.mayHaveTransparency,
              thumbnailUrl: '',
            };
            commit({
              ...state.current,
              items: [...state.current.items, item],
            });
            unclaimedStorage = undefined;
            rollImport.added(file, confirmed);
            const thumbnailPhoto = loaded;
            if (!activated) {
              activated = true;
              if (
                !requested.current &&
                initialSelection === selection.current
              ) {
                setPreviewLoading(true);
                showFrame(id, loaded);
                loaded = undefined;
              }
            }
            const result = await photoThumbnail(thumbnailPhoto).catch(
              () => undefined,
            );
            if (!state.current.items.some((frame) => frame.id === id)) continue;
            const thumbnailUrl = result ? URL.createObjectURL(result) : '';
            if (thumbnailUrl) thumbnails.current.add(thumbnailUrl);
            commit({
              ...state.current,
              items: state.current.items.map((frame) =>
                frame.id === id
                  ? { ...frame, thumbnailUrl, thumbnailFailed: !result }
                  : frame,
              ),
            });
          } catch (cause) {
            failures.push(
              `${file.name}: ${cause instanceof Error ? cause.message : 'Could not open photo.'}`,
            );
          } finally {
            loaded?.dispose();
            unclaimedStorage?.release();
            if (generation.current === token)
              setProgress({
                done: index + 1,
                total: files.length,
              });
          }
        }
      } finally {
        if (generation.current === token) {
          busy.current = false;
          setProgress(null);
          if (!activated && !requested.current) setPreviewLoading(false);
          if (duplicateToSelect && initialSelection === selection.current)
            void selectPhoto(duplicateToSelect);
          if (duplicates.length)
            reportNotice(
              duplicates.length === 1
                ? `${duplicates[0]} is already open.`
                : `${duplicates.length} photos are already open.`,
            );
          if (failures.length)
            setError((message) =>
              [message, ...failures].filter(Boolean).join('\n'),
            );
        }
      }
    },
    [commit, reportNotice, selectPhoto, showFrame],
  );

  const cancelImport = useCallback(() => {
    generation.current++;
    selection.current++;
    requested.current = null;
    setPendingPhotoId(undefined);
    busy.current = false;
    setProgress(null);
    setPreviewLoading(false);
  }, []);
  const closePhoto = useCallback(
    (id = state.current.activeId) => {
      const previous = state.current;
      if (busy.current || !id) return;
      const next = removeSessionFrame(previous, id);
      if (next === previous) return;

      if (id === previous.activeId || id === requested.current) {
        selection.current++;
        requested.current = null;
        setPendingPhotoId(undefined);
        setPreviewLoading(false);
        setError('');
      }

      commit(next);
      if (id !== previous.activeId) return;
      showPhoto(null);
      if (next.activeId) void selectPhoto(next.activeId);
    },
    [commit, selectPhoto, showPhoto],
  );
  const disposeRoll = useCallback(() => {
    cancelImport();
    commit({ items: [], activeId: null });
    showPhoto(null);
    setError('');
  }, [cancelImport, commit, showPhoto]);

  useEffect(() => {
    const ids = new Set(state.current.items.map(({ id }) => id));
    for (const id of cache.current.keys()) {
      if (!ids.has(id)) cache.current.delete(id);
    }
    const cached = new Set(cache.current.values());
    for (const loaded of resources.current) {
      if (
        loaded !== photo &&
        loaded !== currentPhoto.current &&
        !cached.has(loaded)
      ) {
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
      selection.current++;
      cache.current.clear();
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
    pendingPhotoId,
    error,
    setError,
    openFiles,
    openProjectFrames,
    selectPhoto,
    closePhoto,
    disposeRoll,
    cancelImport,
    previewReady,
    requestPhotoDetail,
    detailLoading,
  };
}
