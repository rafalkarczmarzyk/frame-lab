import { photoAdjustmentsSchema } from '../../core/src/photo-edits';
import {
  isRollProjectName,
  rollProjectSchema,
  rollProjectByteLimit,
  type RollProject,
} from '../../core/src/roll-project';
import {
  newRollFrame,
  rollOutputName,
} from './features/roll/roll-project-files';
import type { RollSource } from './lib/platform';
import {
  sameRollDevelopment,
  useRollPreviews,
  type RollThumbnailAsset,
} from '@/features/roll/use-roll-previews';
import {
  combinedBrightness,
  prepareRollFrame,
} from '@/features/roll/roll-source';
import {
  embedProjectPreviews,
  projectRecentPreviews,
} from '@/features/photo/project-previews';
import { confirmedRollFrame } from '@/features/roll/confirmed-roll';
import { useRollHistory } from '@/features/roll/use-roll-history';
import { usePhotoImportQueue } from '@/features/photo/use-photo-import-queue';
import { StartScreen } from '@/features/start/start-screen';
import {
  browserFilePicker,
  browserRecentFiles,
  cacheRecentPreview,
  forgetRecentPreview,
  forgetBrowserRecentFile,
  pickBrowserFiles,
  pruneBrowserRecentFiles,
  readBrowserRecentFile,
  rememberBrowserFile,
  updateBrowserRecentFiles,
  type RecentFile,
} from '@/lib/recent-files';
import { AppHeader } from '@/components/layout/app-header';
import {
  AppNotification,
  AppNotificationStack,
} from '@/components/ui/app-notification';
import { Button } from '@/components/ui/button';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { FilmRoll, type FilmRollProps } from '@/components/ui/film-roll';
import { IconButton } from '@/components/ui/icon-button';
import { PhotoLoadingIndicator } from '@/features/photo/photo-loading-indicator';
import { EmptyWorkspace } from '@/features/photo/empty-workspace';
import type { PhotoFeedback } from '@/features/photo/negative-workspace';
import { PhotoActions } from '@/features/photo/photo-actions';
import { useFrameEdits } from '@/features/photo/use-frame-edits';
import { usePhotoEditActions } from '@/features/photo/use-photo-edit-actions';
import { usePhotoSession } from '@/features/photo/use-photo-session';
import { useRollExport } from '@/features/photo/use-roll-export';
import type { RollThumbnail } from '@/features/photo/use-roll-thumbnails';
import { PresetToolbar } from '@/features/presets/preset-toolbar';
import { useConfigurationValue } from '@/hooks/use-configuration-value';
import { usePlatform } from '@/hooks/use-platform';
import {
  platform,
  type AvailableUpdate,
  type UpdateCheckResult,
} from '@/lib/platform';
import { Download, LoaderCircle, Save, TriangleAlert } from 'lucide-react';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import { defaultColorPreset } from '../../core/src/color-presets';

const filmRollPreference = 'framelab.showFilmRoll';

const loadWorkspace = () => import('@/features/photo/negative-workspace');
const NegativeWorkspace = lazy(() =>
  loadWorkspace().then(({ NegativeWorkspace }) => ({
    default: NegativeWorkspace,
  })),
);

const RollWorkspace = lazy(() =>
  import('@/features/roll/roll-workspace').then(({ RollWorkspace }) => ({
    default: RollWorkspace,
  })),
);

type OpenRoll = {
  project: RollProject;
  previewProject?: RollProject;
  thumbnails?: ReadonlyMap<string, RollThumbnailAsset>;
  previousThumbnails?: ReadonlyMap<string, RollThumbnailAsset>;
  sources: ReadonlyMap<string, RollSource>;
  revision: number;
};

export default function App() {
  const { isWeb } = usePlatform();
  const [incomingRoll, setIncomingRoll] = useState<File[]>();
  const [projectToOpen, setProjectToOpen] = useState<File>();
  const [unavailableRecent, setUnavailableRecent] = useState<RecentFile>();
  const [fileOpening, setFileOpening] = useState<
    'picker' | RecentFile['kind']
  >();
  const recentOperation = useRef(false);
  const locateInput = useRef<HTMLInputElement>(null);
  const [currentRoll, setCurrentRoll] = useState<OpenRoll>();
  const rollHistory = useRollHistory();
  const rollRevision = useRef(0);
  const [savedRevision, setSavedRevision] = useState<number>();
  const savedRoll = useRef<RollProject | undefined>(undefined);
  const [rollSettingsThumbnails, setRollSettingsThumbnails] =
    useState<ReadonlyMap<string, RollThumbnailAsset>>();
  const liveThumbnails = useRef<ReadonlyMap<string, RollThumbnail>>(new Map());
  const [rollSetup, setRollSetup] = useState<
    'create' | 'open' | 'settings' | 'recover' | null
  >(null);
  const updates = platform().updates;
  const [availableUpdate, setAvailableUpdate] =
    useState<AvailableUpdate | null>(null);
  const [updateCheckMessage, setUpdateCheckMessage] = useState('');
  useEffect(() => {
    if (!updates) return;
    let active = true;
    let messageTimeout: number | undefined;
    const showResult = (result: UpdateCheckResult, manual: boolean) => {
      if (!active) return;
      if (result.status === 'available') {
        window.clearTimeout(messageTimeout);
        setUpdateCheckMessage('');
        setAvailableUpdate(result.release);
      } else if (manual) {
        setAvailableUpdate(null);
        window.clearTimeout(messageTimeout);
        setUpdateCheckMessage(
          result.status === 'current'
            ? 'You’re using the latest version.'
            : 'Could not check for updates. Try again later.',
        );
        messageTimeout = window.setTimeout(
          () => setUpdateCheckMessage(''),
          5000,
        );
      }
    };
    void updates.startup?.then((result) => showResult(result, false));
    const unsubscribe = updates.onCheckRequested(() => {
      void updates.check().then((result) => showResult(result, true));
    });
    return () => {
      active = false;
      window.clearTimeout(messageTimeout);
      unsubscribe();
    };
  }, [updates]);
  const desktopFilmRollVisible = useConfigurationValue('showFilmRoll', true);
  const [webFilmRollVisible, setWebFilmRollVisible] = useState(() => {
    if (!isWeb) return true;
    try {
      return localStorage.getItem(filmRollPreference) !== 'false';
    } catch {
      return true;
    }
  });
  const toggleWebFilmRoll = () => {
    const visible = !webFilmRollVisible;
    setWebFilmRollVisible(visible);
    try {
      localStorage.setItem(filmRollPreference, String(visible));
    } catch {
      // The preference still applies for the current session.
    }
  };
  const recentService = platform().recentFiles;
  const [recentFiles, setRecentFiles] = useState(() =>
    isWeb ? browserRecentFiles() : [],
  );
  useEffect(() => {
    let active = true;
    let revision = 0;
    let previous: RecentFile[] = [];
    const refresh = () => {
      const current = ++revision;
      const checked = recentService
        ? recentService.list()
        : pruneBrowserRecentFiles();
      void checked
        .then((items) => {
          if (!active || current !== revision) return;
          if (recentService) {
            const previewKeys = new Set(
              items.map(({ previewKey }) => previewKey),
            );
            for (const { previewKey } of previous) {
              if (previewKey && !previewKeys.has(previewKey))
                forgetRecentPreview(previewKey);
            }
            previous = items;
          }
          setRecentFiles(items);
        })
        .catch(() => {});
    };
    refresh();
    const unsubscribe = recentService?.subscribe(refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      unsubscribe?.();
      window.removeEventListener('focus', refresh);
    };
  }, [recentService]);

  const rememberFile = useCallback(
    (
      kind: RecentFile['kind'],
      id: string,
      file: File,
      previewKey?: string,
      roll?: Pick<RecentFile, 'rollColor' | 'rollName'>,
      replaceOtherNames = false,
      openedRoll = false,
    ) => {
      const key = `${kind}:${id}`;
      const previous = browserRecentFiles();
      const now = Date.now();
      const existing =
        previous.find((entry) => entry.id === key) ??
        (replaceOtherNames
          ? previous.find((entry) => entry.previewKey === previewKey)
          : undefined);
      const entries = [
        {
          id: key,
          kind,
          name: file.name,
          openedAt: now,
          rollOpenedAt: openedRoll ? now : existing?.rollOpenedAt,
          previewKey,
          ...roll,
        },
        ...previous.filter(
          (entry) =>
            entry.id !== key &&
            !(replaceOtherNames && entry.previewKey === previewKey),
        ),
      ].slice(0, 20);
      rememberBrowserFile(key, file);
      try {
        updateBrowserRecentFiles(entries);
        setRecentFiles(entries);
        for (const entry of previous) {
          if (!entries.some(({ id }) => id === entry.id))
            forgetBrowserRecentFile(entry.id);
        }
      } catch {
        setRecentFiles(entries);
      }
    },
    [],
  );
  function rememberDownloadedRoll(project: RollProject, file: File) {
    const identity = `${project.id}:${file.name}`;
    forgetBrowserRecentFile(`roll:${identity}`);
    rememberFile(
      'roll',
      identity,
      file,
      `roll:${project.id}`,
      { rollColor: project.rollColor, rollName: project.name },
      true,
    );
  }
  const showFilmRoll = isWeb ? webFilmRollVisible : desktopFilmRollVisible;
  const [editMenuHost, setEditMenuHost] = useState<HTMLDivElement | null>(null);
  const [presetToolbarHost, setPresetToolbarHost] =
    useState<HTMLDivElement | null>(null);
  const [historyHost, setHistoryHost] = useState<HTMLDivElement | null>(null);
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState<PhotoFeedback>();
  const showPhotoFeedback = useCallback(
    (message: string, tone: PhotoFeedback['tone'] = 'success') => {
      setPhotoFeedback((previous) => ({
        message,
        tone,
        revision: (previous?.revision ?? 0) + 1,
      }));
    },
    [],
  );
  useEffect(() => {
    if (!photoFeedback) return;
    const timeout = window.setTimeout(
      () => setPhotoFeedback(undefined),
      photoFeedback.tone === 'error' ? 4500 : 1800,
    );
    return () => window.clearTimeout(timeout);
  }, [photoFeedback]);
  const {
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
  } = usePhotoSession(showPhotoFeedback);
  const { batch, exportAll, isExportingRoll, cancelRollExport } =
    useRollExport(setError);
  const viewKeys = useMemo(
    () => session.items.map(({ id }) => id),
    [session.items],
  );
  const initialEdits = useMemo(
    () =>
      new Map(
        session.items.flatMap(({ id, savedEdits }) =>
          savedEdits ? [[id, savedEdits] as const] : [],
        ),
      ),
    [session.items],
  );
  const edits = useFrameEdits(
    session.activeId ?? 'empty',
    viewKeys,
    initialEdits,
    rollHistory.record,
  );
  const editPicker = useRef<HTMLInputElement>(null);
  const editImportTarget = useRef<string | null>(null);
  const requestEditImport = () => {
    editImportTarget.current = session.activeId;
    editPicker.current?.click();
  };
  function applyRollRevision(next: OpenRoll, previous: OpenRoll) {
    const development = (roll: OpenRoll) => ({
      ...roll.project,
      brightness: combinedBrightness(roll.project),
    });
    setCurrentRoll({ ...next, previewProject: savedRoll.current });
    openProjectFrames(next.project, next.sources, {
      sources: previous.sources,
      developmentChanged: !sameRollDevelopment(
        development(previous),
        development(next),
      ),
    });
  }

  function recordRollChange(label: string, before: OpenRoll, after: OpenRoll) {
    edits.commitEdit();
    rollHistory.record({
      label,
      undo: () => applyRollRevision(before, after),
      redo: () => applyRollRevision(after, before),
    });
  }

  const importIntoSession = async (
    files: readonly File[],
    origin: 'picker' | 'drop',
  ) => {
    if (rollSetup || !currentRoll) return;
    let next = currentRoll;
    edits.commitEdit();
    await openFiles(files, origin, {
      prepare(file) {
        if (next.project.frames.length >= 10_000)
          throw Error('A roll can contain up to 10,000 scans.');
        return prepareRollFrame(next.project, newRollFrame(file), file);
      },
      added(file, { frame }) {
        next = {
          ...next,
          project: {
            ...next.project,
            frames: [...next.project.frames, frame],
          },
          sources: new Map(next.sources).set(frame.id, file),
          revision: ++rollRevision.current,
        };
        setCurrentRoll(next);
      },
    });
    if (next !== currentRoll) recordRollChange('Add scans', currentRoll, next);
  };

  const { addFiles, stopImport } = usePhotoImportQueue({
    isExportingRoll,
    openFiles: importIntoSession,
    cancelImport,
    preloadWorkspace: loadWorkspace,
  });

  function removePhoto(id: string) {
    const frameId = session.items.find((frame) => frame.id === id)?.rollFrameId;
    if (currentRoll && frameId) {
      const sources = new Map(currentRoll.sources);
      sources.delete(frameId);
      const next = {
        ...currentRoll,
        project: {
          ...currentRoll.project,
          frames: currentRoll.project.frames.filter(
            (frame) => frame.id !== frameId,
          ),
        },
        sources,
        revision: ++rollRevision.current,
      };
      recordRollChange('Remove frame', currentRoll, next);
      setCurrentRoll(next);
    }
    closePhoto(id);
  }

  function resetRollSession() {
    disposeRoll();
    edits.resetSession();
    rollHistory.reset();
    savedRoll.current = undefined;
    setSavedRevision(undefined);
  }

  function closeSession() {
    stopImport();
    resetRollSession();
    setCurrentRoll(undefined);
  }

  function snapshotRollFrames() {
    const projectFrames = new Map(
      currentRoll?.project.frames.map((frame) => [frame.id, frame]),
    );
    const savedFrames = new Map(
      savedRoll.current?.frames.map((frame) => [frame.id, frame]),
    );
    return session.items.flatMap((item) => {
      const frame = item.rollFrameId
        ? projectFrames.get(item.rollFrameId)
        : undefined;
      if (!frame) return [];
      const binding = confirmedRollFrame(item.file);
      const savedFrame = savedFrames.get(frame.id);
      const sourceFrame = { ...frame, scan: binding?.frame.scan ?? frame.scan };
      const snapshot = edits.snapshot(item.id);
      if (!edits.dirtyIds.has(item.id))
        return [
          {
            id: item.id,
            snapshot,
            frame: savedFrame
              ? {
                  ...sourceFrame,
                  crop: savedFrame.crop,
                  orientation: savedFrame.orientation,
                  metadata: savedFrame.metadata,
                  adjustments: savedFrame.adjustments,
                  disabledModules: savedFrame.disabledModules,
                }
              : sourceFrame,
          },
        ];
      const crop = edits.crops.get(item.id);
      return [
        {
          id: item.id,
          snapshot,
          frame: {
            ...sourceFrame,
            crop: crop && { rect: crop.rect, angle: crop.angle },
            orientation:
              edits.orientations.get(item.id) ?? sourceFrame.orientation,
            metadata: edits.metadataByFrame.get(item.id),
            adjustments: snapshot.adjustments
              ? photoAdjustmentsSchema.parse(snapshot.adjustments)
              : undefined,
            disabledModules: snapshot.disabledModules,
          },
        },
      ];
    });
  }

  function projectWithEdits(
    roll: NonNullable<typeof currentRoll>,
    snapshots = snapshotRollFrames(),
  ) {
    const edited = new Map(snapshots.map(({ frame }) => [frame.id, frame]));
    const retainedFrames = new Set(roll.project.frames.map(({ id }) => id));
    return {
      ...roll.project,
      previews: roll.project.previews?.filter(({ frameId }) =>
        retainedFrames.has(frameId),
      ),
      frames: roll.project.frames.map((frame) => edited.get(frame.id) ?? frame),
    };
  }

  const savedRollPreviews = useMemo(
    () =>
      new Map(
        currentRoll?.project.previewFit === 'contain'
          ? currentRoll.project.previews?.map(({ frameId, jpeg }) => [
              frameId,
              jpeg,
            ])
          : undefined,
      ),
    [currentRoll],
  );
  const backgroundRoll = useMemo(
    () =>
      currentRoll
        ? {
            ...currentRoll.project,
            brightness: combinedBrightness(currentRoll.project),
            frames: currentRoll.project.frames.filter(
              ({ id }) =>
                !savedRollPreviews.has(id) && !currentRoll.thumbnails?.has(id),
            ),
          }
        : undefined,
    [currentRoll, savedRollPreviews],
  );
  const { getPreview: backgroundPreview } = useRollPreviews(
    backgroundRoll,
    currentRoll?.sources,
    previewLoading || !!progress || !!batch || !!rollSetup,
  );
  async function persistRoll(
    roll: RollProject,
    sources: ReadonlyMap<string, RollSource>,
    ready: ReadonlyMap<string, Blob | string>,
    previousProject?: RollProject,
  ) {
    const project = rollProjectSchema.parse(
      await embedProjectPreviews(roll, ready, previousProject),
    );
    const name = rollOutputName(project.name);
    const json = new File([JSON.stringify(project, null, 2) + '\n'], name, {
      type: 'application/json',
    });
    if (json.size > rollProjectByteLimit)
      throw Error('This project exceeds 8 MiB.');
    const service = platform().rollProjects;
    const result = service
      ? await service.save(project, sources, name)
      : await platform().saveFile(json, name);
    if (result === 'cancelled') return;
    if (result === 'download-started') rememberDownloadedRoll(project, json);
    cacheRecentPreview(
      `roll:${project.id}:saved`,
      projectRecentPreviews(project),
    );
    showPhotoFeedback(
      result === 'download-started'
        ? 'Film roll download started'
        : 'Film roll saved',
    );
    return project;
  }

  async function saveCurrentRoll() {
    if (!currentRoll) return false;
    const snapshots = snapshotRollFrames();
    const roll = projectWithEdits(currentRoll, snapshots);
    const ready = new Map<string, Blob | string>();
    const currentProjectFrames = new Map(
      currentRoll.project.frames.map((frame) => [frame.id, frame]),
    );
    for (const { id, frame } of snapshots) {
      const thumbnail = liveThumbnails.current.get(id);
      if (thumbnail?.src && !thumbnail.failed && !thumbnail.loading)
        ready.set(frame.id, thumbnail.src);
      else {
        const readyThumbnail = currentRoll.thumbnails?.get(frame.id);
        const readySource = readyThumbnail?.blob ?? readyThumbnail?.src;
        if (readySource && !edits.dirtyIds.has(id)) {
          ready.set(frame.id, readySource);
          continue;
        }
        const original = currentProjectFrames.get(frame.id);
        const background = original && backgroundPreview(original);
        if (!edits.dirtyIds.has(id) && background?.blob && !background.negative)
          ready.set(frame.id, background.blob);
      }
    }
    const project = await persistRoll(
      roll,
      currentRoll.sources,
      ready,
      currentRoll.previewProject,
    );
    if (!project) return false;
    savedRoll.current = project;
    setSavedRevision(currentRoll.revision);
    snapshots.forEach(({ id, snapshot }) => edits.markSaved(id, snapshot));
    setCurrentRoll((roll) =>
      roll === currentRoll
        ? { ...roll, project, previewProject: project }
        : roll,
    );
    return true;
  }

  const actions = usePhotoEditActions({
    frames: session.items,
    saveProject: currentRoll ? saveCurrentRoll : undefined,
    activeId: session.activeId,
    edits,
    closePhoto: removePhoto,
    disposeRoll: closeSession,
    projectDirty: !!currentRoll && currentRoll.revision !== savedRevision,
    reportError: setError,
    reportSaved: () => showPhotoFeedback('File saved'),
    requestImport: requestEditImport,
    blocked: !!progress || !!batch || !!rollSetup,
  });
  const pendingEditAction = actions.pending;
  const clearEdits = pendingEditAction?.kind === 'clear';
  const importEdits = pendingEditAction?.kind === 'import';
  const dismissOne = pendingEditAction?.kind === 'close';
  const exportPhotos = useMemo(
    () =>
      session.items.map((item) => ({
        ...item,
        orientation: edits.orientations.get(item.id),
      })),
    [session.items, edits.orientations],
  );
  const rememberThumbnails = useCallback(
    (thumbnails: ReadonlyMap<string, RollThumbnail>) => {
      liveThumbnails.current = thumbnails;
      if (currentRoll) {
        const rollFrames = new Map(
          session.items.map((item) => [
            item.rollFrameId,
            thumbnails.get(item.id)?.src,
          ]),
        );
        cacheRecentPreview(
          `roll:${currentRoll.project.id}`,
          currentRoll.project.frames.map(({ id, source }) => ({
            id,
            name: source.name,
            src: rollFrames.get(id) ?? '',
          })),
        );
        return;
      }
      for (const frame of session.items) {
        const src = thumbnails.get(frame.id)?.src;
        if (src)
          cacheRecentPreview(`scan:${frame.sourceIdentity}`, [
            { name: frame.photo.name, src },
          ]);
      }
    },
    [currentRoll, session.items],
  );

  const activeFrame = session.items.find(({ id }) => id === session.activeId);
  const loading = !!progress;
  const navigateFrames = useEffectEvent((event: KeyboardEvent) => {
    const { key, target } = event;
    if (
      (key !== 'ArrowLeft' && key !== 'ArrowRight') ||
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      loading ||
      batch ||
      actions.busy ||
      rollSetup ||
      document.querySelector('dialog[open]')
    )
      return;
    if (
      target instanceof Element &&
      target.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="slider"], [role="spinbutton"], [role="combobox"], [role="listbox"], [role="menu"], [role="menubar"], [role="tablist"], [role="radiogroup"], [role="separator"]',
      )
    )
      return;
    const index = session.items.findIndex(({ id }) => id === session.activeId);
    if (index < 0) return;
    const next = session.items[index + (key === 'ArrowRight' ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    void selectPhoto(next.id);
  });
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => navigateFrames(event);
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, []);

  const input = useRef<HTMLInputElement>(null);
  const exportActive = useRef<(() => void) | null>(null);
  const registerExport = useCallback((run: (() => void) | null) => {
    exportActive.current = run;
  }, []);
  const showStart = !currentRoll && !session.items.length;
  const fileActionsBusy =
    !!rollSetup || loading || !!batch || actions.busy || !!fileOpening;

  function openProjectFile(file: File) {
    stopImport();
    setProjectToOpen(file);
    setRollSetup('open');
  }

  function pickFile(
    kind: RecentFile['kind'],
    onFile: (files: File[]) => void,
    fallback: () => void,
    multiple = false,
  ) {
    if (!isWeb || !browserFilePicker()) {
      fallback();
      return;
    }
    recentOperation.current = true;
    setFileOpening('picker');
    void pickBrowserFiles(kind, multiple)
      .then((files) => {
        if (files.length) onFile(files);
      })
      .catch((cause) => {
        if (cause instanceof DOMException && cause.name === 'AbortError')
          return;
        if (
          cause instanceof DOMException &&
          (cause.name === 'SecurityError' || cause.name === 'NotAllowedError')
        ) {
          fallback();
          return;
        }
        setError(
          cause instanceof Error
            ? cause.message
            : 'Could not open the selected file.',
        );
      })
      .finally(() => {
        recentOperation.current = false;
        setFileOpening(undefined);
      });
  }

  function importScans(files: File[], origin: 'picker' | 'drop' = 'picker') {
    if (!files.length || rollSetup) return;
    if (currentRoll) {
      if (!loading && !batch && !actions.busy) addFiles(files, origin);
      return;
    }
    setIncomingRoll(files);
    setRollSetup('create');
  }

  const openPhotoPicker = () => {
    if (fileActionsBusy || recentOperation.current) return;
    pickFile(
      'scan',
      (files) => importScans(files),
      () => input.current?.click(),
      true,
    );
  };
  const exportPhoto = () => exportActive.current?.();
  const onFileCommand = useEffectEvent((command: 'open' | 'export') => {
    if (rollSetup || document.querySelector('dialog[open]')) return;
    if (command === 'export') exportPhoto();
  });
  const showRollSetup = (mode: 'create' | 'open' | 'settings') => {
    if (rollSetup || loading || batch || actions.busy) return;
    stopImport();
    setProjectToOpen(undefined);
    if (mode === 'settings' && currentRoll) {
      const sessionFrames = new Map(
        session.items.map((item) => [item.rollFrameId, item.id]),
      );
      const initial = new Map<string, RollThumbnailAsset>();
      for (const frame of currentRoll.project.frames) {
        const id = sessionFrames.get(frame.id);
        const live = id && liveThumbnails.current.get(id);
        const developed = backgroundPreview(frame);
        const cached = currentRoll.thumbnails?.get(frame.id);
        const saved = savedRollPreviews.get(frame.id);
        if (live && live.src && !live.loading && !live.failed) {
          initial.set(frame.id, { src: live.src });
        } else {
          const stale = !!id && edits.dirtyIds.has(id);
          if (cached) initial.set(frame.id, { ...cached, stale });
          else if (developed?.blob && !developed.negative)
            initial.set(frame.id, { blob: developed.blob, stale });
          else if (saved) initial.set(frame.id, { src: saved, stale });
        }
      }
      setRollSettingsThumbnails(initial);
    }
    setRollSetup(mode);
  };
  const openRollSetup = () => showRollSetup('create');
  const openSavedRoll = () => {
    if (fileActionsBusy || recentOperation.current) return;
    pickFile(
      'roll',
      ([file]) => {
        if (file) openProjectFile(file);
      },
      () => showRollSetup('open'),
    );
  };

  function openRecentFile(entry: RecentFile) {
    if (fileActionsBusy || recentOperation.current) return;
    setUnavailableRecent(undefined);
    recentOperation.current = true;
    setFileOpening(entry.kind);
    const read = recentService
      ? recentService.read(entry)
      : readBrowserRecentFile(entry);
    void read
      .then((file) => {
        if (!file) {
          setUnavailableRecent(entry);
          return;
        }
        if (entry.kind === 'roll') openProjectFile(file);
        else importScans([file]);
      })
      .catch(() => setUnavailableRecent(entry))
      .finally(() => {
        recentOperation.current = false;
        setFileOpening(undefined);
      });
  }

  function locateRecentFile() {
    if (!unavailableRecent || fileActionsBusy) return;
    pickFile(
      unavailableRecent.kind,
      ([file]) => {
        if (file) openLocatedFile(file);
      },
      () => locateInput.current?.click(),
    );
  }

  function openLocatedFile(file: File) {
    if (!unavailableRecent) return;
    const { kind } = unavailableRecent;
    setUnavailableRecent(undefined);
    if (kind === 'roll') openProjectFile(file);
    else importScans([file]);
  }

  function removeRecent(id?: string) {
    for (const entry of recentFiles) {
      if (
        (id === undefined || entry.id === id) &&
        (!entry.previewKey ||
          !recentFiles.some(
            (other) =>
              id !== undefined &&
              other.id !== id &&
              other.previewKey === entry.previewKey,
          ))
      )
        forgetRecentPreview(entry.previewKey ?? `history:${entry.id}`);
    }
    if (recentService) {
      void recentService
        .remove(id)
        .catch(() => setError('Could not update recent files.'));
    } else {
      const remaining = recentFiles.filter(
        (entry) => id !== undefined && entry.id !== id,
      );
      for (const entry of recentFiles) {
        if (id === undefined || entry.id === id)
          forgetBrowserRecentFile(entry.id);
      }
      try {
        updateBrowserRecentFiles(remaining);
        setRecentFiles(remaining);
      } catch {
        setError('Could not update recent files.');
      }
    }
    if (id === undefined || unavailableRecent?.id === id)
      setUnavailableRecent(undefined);
  }

  const openNativeRecent = useEffectEvent((id: string) => {
    if (document.querySelector('dialog[open]')) return;
    const item = recentFiles.find((entry) => entry.id === id);
    if (item) openRecentFile(item);
  });
  useEffect(
    () => recentService?.onOpen((id) => openNativeRecent(id)),
    [recentService],
  );
  const onRollCommand = useEffectEvent((command: string) => {
    if (document.querySelector('dialog[open]')) return;
    if (command === 'new-roll') openRollSetup();
    if (command === 'open-roll') openSavedRoll();
    if (command === 'roll-settings' && currentRoll) showRollSetup('settings');
    if (command === 'close-roll' && currentRoll) actions.requestRoll();
  });
  useEffect(
    () =>
      platform().rollProjects?.subscribe((command) => onRollCommand(command)),
    [],
  );
  useEffect(
    () => platform().onFileCommand?.((command) => onFileCommand(command)),
    [],
  );

  const importDrop = useEffectEvent((selection: File[]) => {
    if (fileActionsBusy) return;
    const [file] = selection;
    if (selection.length === 1 && file && isRollProjectName(file.name))
      openProjectFile(file);
    else importScans(selection, 'drop');
  });
  useEffect(() => {
    const isFileDrag = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const overCanvas = (target: EventTarget | null) =>
      target instanceof Element && !!target.closest('[data-photo-canvas]');
    const enter = (event: DragEvent) => {
      if (!isFileDrag(event) || rollSetup) return;
      event.preventDefault();
      setIsDragging(overCanvas(event.target));
    };
    const over = (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      // Prevent native navigation even outside the accepted drop area.
      event.preventDefault();
      if (rollSetup) return;
      const accepted = overCanvas(event.target);
      if (event.dataTransfer)
        event.dataTransfer.dropEffect = accepted ? 'copy' : 'none';
      setIsDragging(accepted);
      if (!accepted) event.stopPropagation();
    };
    const leave = (event: DragEvent) => {
      if (!isFileDrag(event) || rollSetup) return;
      const destination =
        event.relatedTarget ??
        document.elementFromPoint(event.clientX, event.clientY);
      setIsDragging(overCanvas(destination));
    };
    const reset = () => setIsDragging(false);
    const drop = (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      if (rollSetup) return;
      reset();
      if (!overCanvas(event.target)) {
        event.stopPropagation();
        return;
      }
      const files = event.dataTransfer?.files;
      if (!files?.length || rollSetup) return;
      importDrop(Array.from(files));
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') reset();
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over, true);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop, true);
    window.addEventListener('dragend', reset);
    window.addEventListener('blur', reset);
    window.addEventListener('keydown', keydown);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over, true);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop, true);
      window.removeEventListener('dragend', reset);
      window.removeEventListener('blur', reset);
      window.removeEventListener('keydown', keydown);
    };
  }, [rollSetup]);

  const openingProject = rollSetup === 'open';
  const openingRoll =
    openingProject ||
    fileOpening === 'roll' ||
    (!!currentRoll && !session.activeId && previewLoading);
  const openingLabel = openingRoll
    ? 'Opening film roll…'
    : progress
      ? progress.total > 1
        ? `Adding photos · ${progress.done} of ${progress.total}`
        : 'Opening photo…'
      : fileOpening === 'scan'
        ? 'Opening photo…'
        : previewLoading
          ? 'Preparing preview…'
          : undefined;
  const loadingLabel =
    batch?.phase === 'exporting'
      ? `Exporting roll · ${batch.done} of ${batch.total} processed`
      : (batch?.label ?? openingLabel);
  const loadingProgress = batch
    ? batch.phase === 'exporting'
      ? batch
      : undefined
    : !openingRoll && progress && progress.total > 1
      ? progress
      : undefined;
  const cancelLoading = batch
    ? cancelRollExport
    : openingProject
      ? closeRollSetup
      : progress || previewLoading
        ? stopImport
        : undefined;
  const pendingRollFrame = currentRoll?.project.frames.find(
    ({ id }) => id === (pendingPhotoId ?? activeFrame?.rollFrameId),
  );
  const pendingRollThumb = pendingRollFrame
    ? backgroundPreview(pendingRollFrame)
    : undefined;
  const pendingReady =
    pendingRollFrame && currentRoll?.thumbnails?.get(pendingRollFrame.id);
  const pendingPrevious =
    pendingRollFrame &&
    currentRoll?.previousThumbnails?.get(pendingRollFrame.id);

  const canvasProps = { draggingPhoto: isDragging, addToRoll: !!currentRoll };

  function closeRollSetup() {
    setProjectToOpen(undefined);
    setIncomingRoll(undefined);
    setRollSetup(null);
  }

  const renderFilmRoll = (
    thumbnails?: ReadonlyMap<string, RollThumbnail>,
    renderPhotoActions?: FilmRollProps['renderPhotoActions'],
  ) => {
    if (!showFilmRoll || (!currentRoll && !session.items.length)) return null;

    return (
      <FilmRoll
        className="shrink-0"
        variant={currentRoll?.project.rollColor}
        photos={session.items.map((item) => {
          const preview = thumbnails?.get(item.id);
          const saved = item.rollFrameId
            ? savedRollPreviews.get(item.rollFrameId)
            : undefined;
          const frame = currentRoll?.project.frames.find(
            ({ id }) => id === item.rollFrameId,
          );
          const background = frame ? backgroundPreview(frame) : undefined;
          const ready =
            item.rollFrameId && currentRoll?.thumbnails?.get(item.rollFrameId);
          const previous =
            item.rollFrameId &&
            currentRoll?.previousThumbnails?.get(item.rollFrameId);
          const live =
            preview && !preview.loading && !preview.failed ? preview.src : '';
          const fresh = live
            ? { src: live }
            : ready ||
              (background?.blob && !background.negative
                ? { blob: background.blob }
                : undefined);
          const src =
            fresh?.src ??
            (fresh?.blob
              ? ''
              : saved || preview?.src || (previous && previous.src) || '');
          const blob =
            fresh?.blob ?? (!src && previous ? previous.blob : undefined);
          return {
            id: item.id,
            src,
            blob,
            name: item.photo.name,
            thumbnailStatus:
              src || blob
                ? undefined
                : preview?.failed || background?.error
                  ? ('failed' as const)
                  : ('loading' as const),
            saved: edits.savedIds.has(item.id),
            dirty: edits.dirtyIds.has(item.id),
          };
        })}
        renderPhotoActions={renderPhotoActions}
        disabled={fileActionsBusy && !pendingPhotoId}
        activePhotoId={session.activeId ?? undefined}
        onSelectPhoto={(id) => !batch && void selectPhoto(id)}
        onRollSettings={
          currentRoll ? () => showRollSetup('settings') : undefined
        }
        closePhotoLabel={currentRoll ? 'Remove from roll' : undefined}
        onClosePhoto={(id) => actions.requestClose(id)}
      />
    );
  };

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-app-base text-content-primary">
      {pendingEditAction && (
        <ConfirmationDialog
          title={
            clearEdits
              ? 'Clear all edits?'
              : importEdits
                ? 'Replace unsaved edits?'
                : dismissOne
                  ? currentRoll
                    ? 'Remove frame from roll?'
                    : 'Close photo?'
                  : pendingEditAction.kind === 'window'
                    ? 'Close FrameLab?'
                    : currentRoll
                      ? 'Close roll?'
                      : 'Dispose roll?'
          }
          description={
            pendingEditAction.kind === 'clear' ? (
              <>
                Reset all edits for {actions.target?.photo.name}, including
                calibration, crop, rotation, and flips. This also removes the
                saved edits for this photo.
                {pendingEditAction.locations.length > 0 && (
                  <span className="mt-2 block break-all">
                    Saved edits to remove:{' '}
                    {pendingEditAction.locations.join(', ')}
                  </span>
                )}
              </>
            ) : importEdits ? (
              <>
                {currentRoll
                  ? `Replace the geometry and metadata for ${actions.target?.photo.name}?`
                  : `Replace the unsaved edits for ${actions.target?.photo.name} with the imported edits?`}
              </>
            ) : dismissOne ? (
              currentRoll ? (
                <>
                  Remove {actions.target?.photo.name} and its edits from this
                  roll? The original scan will remain on disk.
                </>
              ) : (
                <>{actions.target?.photo.name} has unsaved changes.</>
              )
            ) : currentRoll && actions.hasDirty ? (
              <>This roll has unsaved changes.</>
            ) : currentRoll ? (
              <>Close the current film roll?</>
            ) : actions.dirtyTargets.length ? (
              <>{actions.dirtyTargets.length} photos have unsaved changes.</>
            ) : (
              <>Close all {session.items.length} photos in this session?</>
            )
          }
          confirmLabel={
            clearEdits
              ? 'Clear all edits'
              : importEdits
                ? 'Replace edits'
                : dismissOne && currentRoll
                  ? 'Remove from roll'
                  : actions.hasDirty
                    ? 'Discard changes'
                    : currentRoll
                      ? 'Close roll'
                      : 'Dispose roll'
          }
          confirmColor={clearEdits ? 'crimson' : undefined}
          alternate={
            !clearEdits &&
            !importEdits &&
            (dismissOne
              ? !currentRoll && actions.dirtyTargets.length
              : actions.hasDirty)
              ? {
                  label: 'Save and close',
                  onSelect: () => void actions.saveAndClose(),
                }
              : undefined
          }
          busy={actions.busy}
          error={actions.dialogError}
          onCancel={actions.cancel}
          onConfirm={() => void actions.confirm()}
        />
      )}
      <input
        ref={editPicker}
        type="file"
        accept=".framelab"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) actions.importFile(file, editImportTarget.current);
          event.currentTarget.value = '';
        }}
      />
      <AppHeader
        showToolbar={!showStart && (!rollSetup || rollSetup === 'open')}
        hideAppMenu={!!rollSetup && rollSetup !== 'open'}
        recentFiles={recentFiles}
        onOpenRecent={openRecentFile}
        onRemoveRecent={removeRecent}
        fileMenuItems={
          isWeb
            ? [
                {
                  label: 'Create roll',
                  disabled: loading || !!batch || actions.busy,
                  onSelect: openRollSetup,
                },
                {
                  label: 'Open roll…',
                  disabled: loading || !!batch || actions.busy,
                  onSelect: openSavedRoll,
                },
                {
                  label: 'Open Recent',
                  submenu: [
                    ...recentFiles.map((entry) => ({
                      id: entry.id,
                      label: recentFiles.some(
                        (other) =>
                          other.id !== entry.id && other.name === entry.name,
                      )
                        ? `${entry.name} (${entry.location ?? entry.kind})`
                        : entry.name,
                      disabled: fileActionsBusy,
                      onSelect: () => openRecentFile(entry),
                    })),
                    {
                      label: 'Clear Recent',
                      separatorBefore: recentFiles.length > 0,
                      disabled: recentFiles.length === 0,
                      onSelect: () => removeRecent(),
                    },
                  ],
                },
                {
                  label: 'Save roll',
                  disabled: !actions.canEdit,
                  onSelect: () => void actions.requestSave(),
                },
                {
                  label: 'Roll settings…',
                  disabled: !currentRoll || fileActionsBusy,
                  onSelect: () => showRollSetup('settings'),
                },
                {
                  label: 'Import old geometry and metadata…',
                  disabled: !activeFrame?.editStorage || !actions.canEdit,
                  onSelect: requestEditImport,
                },
                {
                  label: 'Export…',
                  disabled: !photo || loading || !!batch,
                  onSelect: exportPhoto,
                },
                {
                  label: 'Close roll…',
                  separatorBefore: true,
                  disabled:
                    (!currentRoll && !session.items.length) ||
                    loading ||
                    !!batch ||
                    actions.busy,
                  onSelect: actions.requestRoll,
                },
              ]
            : undefined
        }
        editMenu={isWeb && <div ref={setEditMenuHost} className="contents" />}
        viewMenuItems={
          isWeb
            ? [
                {
                  label: 'Show Film Roll',
                  checkRole: 'checkbox',
                  checked: showFilmRoll,
                  onSelect: toggleWebFilmRoll,
                },
              ]
            : undefined
        }
        zoomAction={<div ref={setZoomHost} />}
        historyAction={<div ref={setHistoryHost} />}
        photoAction={
          !showStart && (
            <>
              <PhotoActions
                hasPhoto={session.items.length > 0}
                hasRoll={!!currentRoll}
                loading={fileActionsBusy}
                onOpen={() => openPhotoPicker()}
                onNewRoll={openRollSetup}
                onOpenRoll={openSavedRoll}
                onRollSettings={
                  currentRoll ? () => showRollSetup('settings') : undefined
                }
                onClose={() => actions.requestClose()}
                onSaveEdits={() => void actions.requestSave()}
                saveLabel={currentRoll ? 'Save roll' : undefined}
                photoCount={session.items.length}
                onDisposeRoll={actions.requestRoll}
              />
              <IconButton
                label="Save roll"
                disabled={!actions.canEdit}
                aria-busy={actions.busy || undefined}
                onClick={() => void actions.requestSave()}
              >
                {actions.busy ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                  />
                ) : (
                  <Save aria-hidden="true" className="size-4" />
                )}
              </IconButton>
              {currentRoll && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={fileActionsBusy}
                  onClick={actions.requestRoll}
                >
                  Close roll
                </Button>
              )}
            </>
          )
        }
        presetAction={
          <div
            id="preset-actions"
            ref={setPresetToolbarHost}
            className="min-w-0 shrink [&:has(>[data-preset-live])>.preset-placeholder]:hidden"
          >
            <div className="preset-placeholder" aria-hidden="true" inert>
              <PresetToolbar
                subject="color settings"
                selected={defaultColorPreset.id}
                options={[
                  {
                    value: defaultColorPreset.id,
                    label: defaultColorPreset.name,
                  },
                ]}
                onSelect={() => {}}
                onSave={() => {}}
                items={[]}
                disabled
              />
            </div>
          </div>
        }
      >
        <div
          id="export-actions"
          className="[&:has(>[data-export-live])>.export-placeholder]:hidden"
        >
          <div className="export-placeholder">
            <Button size="sm" disabled aria-label="Export JPG">
              <Download aria-hidden="true" />
              <span className="hidden md:inline">Export JPG</span>
            </Button>
          </div>
        </div>
      </AppHeader>
      <input
        ref={locateInput}
        type="file"
        accept={
          unavailableRecent?.kind === 'roll'
            ? '.json,.framelab-roll'
            : undefined
        }
        aria-label="Locate recent file"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) openLocatedFile(file);
        }}
      />
      <input
        ref={input}
        type="file"
        multiple
        accept={
          platform().decodeRawPhoto
            ? undefined
            : 'image/jpeg,image/png,.jpg,.jpeg,.png'
        }
        aria-label="Choose photos"
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          importScans(files);
          event.currentTarget.value = '';
        }}
      />
      <main
        className={
          rollSetup && rollSetup !== 'open'
            ? 'hidden'
            : 'relative flex min-h-0 flex-1 flex-col'
        }
      >
        {loadingLabel && (
          <PhotoLoadingIndicator
            label={loadingLabel}
            progress={loadingProgress}
            onCancel={cancelLoading}
            compact={
              !!currentRoll &&
              previewLoading &&
              !progress &&
              !openingProject &&
              !batch
            }
          />
        )}
        <AppNotificationStack>
          {updates && availableUpdate && (
            <AppNotification
              icon={<Download aria-hidden="true" />}
              action={{
                label: 'Open release',
                onClick: () => {
                  void updates.openRelease(availableUpdate.url).catch(() => {
                    setError(
                      'Could not open the FrameLab release in your browser.',
                    );
                  });
                },
              }}
              dismissLabel="Dismiss update notification"
              onDismiss={() => setAvailableUpdate(null)}
            >
              FrameLab {availableUpdate.version} is available.
            </AppNotification>
          )}
          {updateCheckMessage && (
            <AppNotification>{updateCheckMessage}</AppNotification>
          )}
          {unavailableRecent && (
            <AppNotification
              role="alert"
              action={{ label: 'Locate file…', onClick: locateRecentFile }}
              dismissLabel="Dismiss missing file notification"
              onDismiss={() => setUnavailableRecent(undefined)}
            >
              Could not reopen {unavailableRecent.name}.
            </AppNotification>
          )}
          {error && (
            <AppNotification
              role="alert"
              icon={<TriangleAlert aria-hidden="true" />}
              dismissLabel="Dismiss error notification"
              onDismiss={() => setError('')}
            >
              <span className="whitespace-pre-line">{error}</span>
            </AppNotification>
          )}
        </AppNotificationStack>
        {showStart ? (
          <StartScreen
            recent={recentFiles}
            disabled={fileActionsBusy}
            dragging={isDragging}
            onNewRoll={openRollSetup}
            onChooseScans={openPhotoPicker}
            onOpenRoll={openSavedRoll}
            onOpenSettings={() =>
              window.dispatchEvent(new Event('framelab-open-settings'))
            }
            onOpenRecent={openRecentFile}
            onRemoveRecent={removeRecent}
          />
        ) : (
          <Suspense
            fallback={
              <EmptyWorkspace {...canvasProps} filmRoll={renderFilmRoll()} />
            }
          >
            <NegativeWorkspace
              key={currentRoll?.project.id}
              {...canvasProps}
              photo={photo}
              loading={previewLoading || loading}
              documentKey={session.activeId ?? 'empty'}
              viewKeys={viewKeys}
              onPreviewReady={previewReady}
              onRequestPhotoDetail={requestPhotoDetail}
              detailLoading={detailLoading}
              zoomHost={zoomHost}
              historyHost={historyHost}
              editMenuHost={editMenuHost}
              presetToolbarHost={presetToolbarHost}
              pendingPhotoId={pendingPhotoId}
              savedRollPreviews={savedRollPreviews}
              temporaryRollPreview={pendingReady?.src ?? pendingPrevious?.src}
              backgroundRollPreview={
                pendingReady?.blob ??
                (pendingRollThumb?.negative
                  ? undefined
                  : pendingRollThumb?.blob) ??
                pendingPrevious?.blob
              }
              orientation={edits.orientations.get(session.activeId ?? '')}
              edits={{
                ...edits,
                historyStatus: rollHistory.status,
                restoreHistory(direction) {
                  if (fileActionsBusy) return;
                  edits.commitEdit();
                  rollHistory.restore(direction);
                },
              }}
              canClearEdits={actions.canEdit}
              onClearEdits={() => void actions.requestClear()}
              exportPhotos={exportPhotos}
              activePhotoId={session.activeId ?? ''}
              batchBusy={!!batch}
              onExportAll={(options) => {
                if (!loading) void exportAll(exportPhotos, options);
              }}
              onExportError={setError}
              registerExport={registerExport}
              filmRoll={renderFilmRoll}
              onRecentThumbnails={rememberThumbnails}
              photoFeedback={photoFeedback}
              showPhotoFeedback={showPhotoFeedback}
            />
          </Suspense>
        )}
      </main>
      {rollSetup && (
        <Suspense
          fallback={
            openingProject ? null : (
              <div className="relative min-h-0 flex-1">
                <PhotoLoadingIndicator
                  label="Opening roll setup…"
                  onCancel={closeRollSetup}
                />
              </div>
            )
          }
        >
          <RollWorkspace
            openOnStart={rollSetup === 'open'}
            initialOpenFile={projectToOpen}
            onSavedDownload={rememberDownloadedRoll}
            onNeedsSetup={() => setRollSetup('recover')}
            initialProject={
              rollSetup === 'settings' && currentRoll
                ? {
                    project: projectWithEdits(currentRoll),
                    previewProject: currentRoll.previewProject,
                    thumbnails: rollSettingsThumbnails,
                    sources: currentRoll.sources,
                  }
                : undefined
            }
            initialScans={incomingRoll?.map((file) => ({ file }))}
            onCancel={(thumbnails) => {
              if (rollSetup === 'settings' && thumbnails?.size)
                setCurrentRoll(
                  (roll) =>
                    roll && {
                      ...roll,
                      thumbnails: new Map([
                        ...(roll.thumbnails ?? []),
                        ...thumbnails,
                      ]),
                    },
                );
              closeRollSetup();
            }}
            onConfirm={async (
              project,
              sources,
              changed,
              openedFile,
              thumbnails,
            ) => {
              if (
                rollSetup !== 'settings' &&
                actions.hasDirty &&
                !window.confirm(
                  'Replace the current roll and discard its unsaved changes?',
                )
              ) {
                if (rollSetup === 'open') setRollSetup(null);
                return;
              }
              const previous =
                rollSetup === 'settings' ? currentRoll : undefined;
              const developmentChanged =
                !!previous &&
                !sameRollDevelopment(
                  {
                    ...previous.project,
                    brightness: combinedBrightness(previous.project),
                  },
                  { ...project, brightness: combinedBrightness(project) },
                );
              const keptSources =
                previous &&
                new Set(
                  project.frames
                    .filter(
                      ({ id }) => previous.sources.get(id) === sources.get(id),
                    )
                    .map(({ id }) => id),
                );
              const previousFrames = new Map(
                previous?.project.frames.map((frame) => [frame.id, frame]),
              );
              const nextProject = previous
                ? {
                    ...project,
                    frames: project.frames.map((frame) =>
                      keptSources?.has(frame.id)
                        ? (previousFrames.get(frame.id) ?? frame)
                        : frame,
                    ),
                    previews: developmentChanged
                      ? undefined
                      : project.previews?.filter(({ frameId }) =>
                          keptSources?.has(frameId),
                        ),
                    previewFit: developmentChanged
                      ? undefined
                      : project.previewFit,
                  }
                : project;
              const previousThumbnails =
                previous &&
                new Map(
                  [...(rollSettingsThumbnails ?? [])].filter(([id]) =>
                    keptSources?.has(id),
                  ),
                );
              stopImport();
              if (!previous) resetRollSession();
              const next = {
                project: nextProject,
                previewProject: previous ? savedRoll.current : nextProject,
                thumbnails,
                previousThumbnails,
                sources,
                revision:
                  previous && !changed
                    ? previous.revision
                    : ++rollRevision.current,
              };
              if (previous && changed)
                recordRollChange('Roll settings', previous, next);
              else if (openedFile && !changed) {
                savedRoll.current = nextProject;
                setSavedRevision(next.revision);
              }
              setCurrentRoll(next);
              setRollSetup(null);
              setIncomingRoll(undefined);
              setProjectToOpen(undefined);
              if (openedFile) {
                cacheRecentPreview(
                  `roll:${project.id}:saved`,
                  projectRecentPreviews(project),
                );
                if (isWeb)
                  rememberFile(
                    'roll',
                    `${project.id}:${openedFile.name}`,
                    openedFile,
                    `roll:${project.id}`,
                    { rollColor: project.rollColor, rollName: project.name },
                    false,
                    true,
                  );
                else
                  void platform()
                    .rollProjects?.remember?.(openedFile)
                    .catch(() => setError('Could not update recent files.'));
              }
              openProjectFrames(
                nextProject,
                sources,
                previous && {
                  sources: previous.sources,
                  developmentChanged,
                },
              );
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
