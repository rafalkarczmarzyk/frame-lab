import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Film, FlaskConical, Pipette, Sun } from 'lucide-react';
import { rollColorName } from '../../../../core/src/roll-colors';
import { RangeField } from '@/components/ui/range-field';
import {
  embedProjectPreviews,
  projectRecentPreviews,
} from '../photo/project-previews';
import { cacheRecentPreview } from '@/lib/recent-files';
import { PhotoLoadingIndicator } from '../photo/photo-loading-indicator';
import { PhotoDropOverlay } from '../photo/photo-drop-overlay';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { FilmRollStart } from '@/components/brand/film-roll-start';
import { RollColorDialog } from './roll-color-dialog';
import { AppHeader } from '@/components/layout/app-header';
import {
  EditorWorkspace,
  ToolSidebar,
  ToolSidebarFooter,
} from '@/components/layout/editor-workspace';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Select } from '@/components/ui/select';
import {
  platform,
  type AvailableUpdate,
  type RollSource,
} from '@/lib/platform';
import {
  colorPlus200Candidate,
  colorPlus200EosRpCalibration,
  type FilmCalibration,
  startingRollBrightness,
  startingTone,
} from '../../../../core/src/roll-development';
import {
  isRollProjectName,
  legacyRollProjectExtension,
  parseRollProject,
  rollProjectByteLimit,
  rollProjectExtension,
  rollProjectSchema,
  type RollProjectFrame,
  type RollProject,
} from '../../../../core/src/roll-project';
import { validateFileSize } from '../photo/limits';
import type { NeutralPoint } from '../../../../core/src/negative-adjustments';
import {
  openCalibrationSample,
  readCalibrationSample,
  removeCalibrationSample,
  saveCalibrationSample,
  type CalibrationSample,
} from './calibration-sample-storage';
import { FilmBaseDialog } from './film-base-dialog';
import { AddScansTile, RollGalleryItem } from './roll-gallery';
import {
  matchSources,
  newRoll,
  newRollFrame,
  rollOutputName,
  sourceReference,
} from './roll-project-files';
import {
  combinedBrightness,
  measureFrameHighlight,
  readRollSource,
} from './roll-source';
import {
  sameRollDevelopment,
  useRollPreviews,
  type RollThumbnailAsset,
} from './use-roll-previews';

type Pick =
  | { kind: 'add' | 'project' | 'reference' | 'match' | 'folder' }
  | { kind: 'link'; id: string };
type PickGeometry = {
  orientation: RollProjectFrame['orientation'];
  crop: RollProjectFrame['crop'];
  metadata: RollProjectFrame['metadata'];
};

const errorMessage = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;

const defaultCalibrationKey = JSON.stringify(
  rollProjectSchema.shape.calibration.parse(colorPlus200EosRpCalibration),
);

export function RollWorkspace({
  onConfirm,
  initialOpenFile,
  onSavedDownload,
  onCancel,
  openOnStart = false,
  onNeedsSetup,
  initialScans = [],
  initialProject,
}: {
  onConfirm?: (
    project: RollProject,
    sources: ReadonlyMap<string, RollSource>,
    changed: boolean,
    openedFile?: File,
    thumbnails?: ReadonlyMap<string, RollThumbnailAsset>,
  ) => void | Promise<void>;
  initialOpenFile?: File;
  onSavedDownload?(project: RollProject, file: File): void;
  onCancel?: (thumbnails?: ReadonlyMap<string, RollThumbnailAsset>) => void;
  openOnStart?: boolean;
  onNeedsSetup?: () => void;
  initialProject?: {
    project: RollProject;
    previewProject?: RollProject;
    thumbnails?: ReadonlyMap<string, RollThumbnailAsset>;
    sources: ReadonlyMap<string, RollSource>;
  };
  initialScans?: readonly ({
    file: File;
  } & Partial<PickGeometry>)[];
} = {}) {
  const [inherited] = useState(() => initialProject);
  const [initial] = useState(() =>
    initialScans.map(({ file, orientation, crop, metadata }) => {
      const frame = newRollFrame(file);
      return {
        file,
        frame: {
          ...frame,
          orientation: orientation ?? frame.orientation,
          crop: crop && { rect: crop.rect, angle: crop.angle },
          metadata,
        },
      };
    }),
  );
  const [project, setProject] = useState(
    () =>
      initialProject?.project ??
      ({
        ...newRoll(),
        frames: initial.map(({ frame }) => frame),
      } as ReturnType<typeof newRoll>),
  );
  const [dragging, setDragging] = useState(false);
  const [choosingColor, setChoosingColor] = useState(false);
  const [files, setFiles] = useState<ReadonlyMap<string, RollSource>>(
    () =>
      initialProject?.sources ??
      new Map(initial.map(({ frame, file }) => [frame.id, file])),
  );
  const [reference, setReference] = useState<File>();
  const [referencePoint, setReferencePoint] = useState<NeutralPoint>();
  const [sample, setSample] = useState<{
    rollId: string;
    calibration: FilmCalibration;
    record: CalibrationSample;
    src: string;
  }>();
  const [confirmRemoveCalibration, setConfirmRemoveCalibration] =
    useState(false);
  const [dirty, setDirty] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState('');
  const [brightnessProgress, setBrightnessProgress] = useState<{
    checked: number;
    total: number;
  }>();
  const [message, setMessage] = useState('');
  const [update, setUpdate] = useState<AvailableUpdate>();
  const [updateMessage, setUpdateMessage] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const openedFile = useRef<File | undefined>(undefined);
  const previewProject = useRef(initialProject?.previewProject);
  const picker = useRef<Pick>({ kind: 'add' });
  const operation = useRef<AbortController | null>(null);
  const { profile, calibration, exposureOffset } = project;
  const brightness = combinedBrightness(project);
  const development = useMemo(
    () => ({ profile, calibration, exposureOffset, brightness }),
    [profile, calibration, exposureOffset, brightness],
  );
  const inheritedFrames = useMemo(
    () => new Map(inherited?.project.frames.map((frame) => [frame.id, frame])),
    [inherited],
  );
  const validInherited = useMemo(() => {
    if (
      !inherited ||
      !sameRollDevelopment(development, {
        ...inherited.project,
        brightness: combinedBrightness(inherited.project),
      })
    )
      return new Map<string, RollThumbnailAsset>();
    return new Map(
      project.frames.flatMap((frame) => {
        const thumbnail = inherited.thumbnails?.get(frame.id);
        return thumbnail &&
          !thumbnail.stale &&
          inheritedFrames.get(frame.id) === frame &&
          inherited.sources.get(frame.id) === files.get(frame.id)
          ? [[frame.id, thumbnail] as const]
          : [];
      }),
    );
  }, [development, files, inherited, inheritedFrames, project.frames]);
  const previewFrames = useMemo(
    () => project.frames.filter(({ id }) => !validInherited.has(id)),
    [project.frames, validInherited],
  );
  const { getPreview, isGenerating } = useRollPreviews(
    { ...project, ...development, frames: previewFrames },
    files,
    !!busy || !!reference,
    200,
  );

  function readyThumbnails() {
    const thumbnails = new Map(validInherited);
    for (const frame of project.frames) {
      const preview = getPreview(frame);
      if (preview?.blob && !preview.negative)
        thumbnails.set(frame.id, { blob: preview.blob });
    }
    return thumbnails;
  }

  function cancelSetup() {
    if (
      !inherited ||
      !sameRollDevelopment(development, {
        ...inherited.project,
        brightness: combinedBrightness(inherited.project),
      })
    ) {
      onCancel?.();
      return;
    }
    const ready = readyThumbnails();
    onCancel?.(
      new Map(
        project.frames.flatMap((frame) => {
          const thumbnail = ready.get(frame.id);
          if (
            !thumbnail ||
            inheritedFrames.get(frame.id) !== frame ||
            inherited.sources.get(frame.id) !== files.get(frame.id)
          )
            return [];
          return [[frame.id, thumbnail] as const];
        }),
      ),
    );
  }

  function choose(action: Pick) {
    if (operation.current) return;
    if (action.kind === 'project' && platform().rollProjects) {
      void openNativeProject();
      return;
    }
    const input = inputRef.current;
    if (!input) return;
    picker.current = action;
    input.multiple =
      action.kind === 'add' ||
      action.kind === 'match' ||
      action.kind === 'folder';
    input.toggleAttribute('webkitdirectory', action.kind === 'folder');
    input.accept =
      action.kind === 'project'
        ? [
            rollProjectExtension,
            legacyRollProjectExtension,
            'application/json',
          ].join(',')
        : '';
    input.click();
  }

  async function run(
    label: string,
    callback: (signal: AbortSignal) => Promise<void>,
  ) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(label);
    setError('');
    setMessage('');
    try {
      await callback(controller.signal);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(errorMessage(cause, 'FrameLab could not finish this action.'));
      else setMessage('Cancelled.');
    } finally {
      operation.current = null;
      setBusy('');
    }
  }

  function removeFrame(id: string) {
    setProject((previous) => ({
      ...previous,
      frames: previous.frames.filter((frame) => frame.id !== id),
    }));
    setFiles((previous) => {
      const remaining = new Map(previous);
      remaining.delete(id);
      return remaining;
    });
    setDirty(true);
  }

  function confirmReplace() {
    return !dirty || window.confirm('Discard unsaved changes to this roll?');
  }

  function reset() {
    if (operation.current || !confirmReplace()) return;
    openedFile.current = undefined;
    setProject(newRoll());
    setFiles(new Map());
    setDirty(false);

    setError('');
    setMessage('');
  }

  function addScans(incoming: File[]) {
    if (operation.current) return;
    const accepted: File[] = [];
    const rejected: string[] = [];
    for (const file of incoming) {
      try {
        validateFileSize(file.size);
        accepted.push(file);
      } catch (cause) {
        rejected.push(`${file.name} — ${errorMessage(cause, 'Invalid file.')}`);
      }
    }
    setError(rejected.join('\n'));
    if (!accepted.length) return;
    const added = accepted.map(newRollFrame);
    const links = added.map(
      (frame, index) => [frame.id, accepted[index]!] as const,
    );
    setProject((previous) => ({
      ...previous,
      frames: [...previous.frames, ...added],
    }));
    setFiles((previous) => new Map([...previous, ...links]));
    setDirty(true);
    setMessage('');
  }

  async function confirmProject(
    project: RollProject,
    files: ReadonlyMap<string, RollSource>,
    signal: AbortSignal,
    changed = dirty,
  ) {
    const { profile, calibration } = project;
    if (!profile || !calibration) return;
    const startingBrightness =
      project.startingBrightness ??
      (!openedFile.current && !initialProject
        ? (await measureStartingBrightness(project, files, signal))?.brightness
        : undefined);
    signal.throwIfAborted();
    await onConfirm?.(
      { ...project, startingBrightness },
      files,
      changed,
      openedFile.current,
      startingBrightness === project.startingBrightness
        ? readyThumbnails()
        : undefined,
    );
  }

  async function loadProject(file: File, signal: AbortSignal) {
    if (file.size > rollProjectByteLimit)
      throw Error('This project exceeds 8 MiB.');
    const opened = parseRollProject(await file.text());
    const desktop = platform().rollProjects;
    const available = desktop
      ? await desktop.locateSources(file, opened.frames, signal)
      : new Map<string, RollSource>();
    signal.throwIfAborted();
    openedFile.current = file;
    previewProject.current = opened;
    setProject(opened);
    setFiles(available);
    setDirty(false);

    const missing = opened.frames.length - available.size;
    if (
      openOnStart &&
      onConfirm &&
      !missing &&
      opened.profile &&
      opened.calibration
    ) {
      await confirmProject(opened, available, signal, false);
      return;
    }

    if (openOnStart) onNeedsSetup?.();
    if (missing > 0)
      setMessage(
        `Locate ${missing} source ${missing === 1 ? 'scan' : 'scans'} to develop this roll.`,
      );
  }

  async function openProject(file: File) {
    if (!confirmReplace()) return;
    await run('Opening project…', async (signal) => {
      try {
        await loadProject(file, signal);
      } catch (error) {
        if (openOnStart && !signal.aborted) onNeedsSetup?.();
        throw error;
      }
    });
  }

  async function openNativeProject() {
    if (!confirmReplace()) return;
    await run('Opening project…', async (signal) => {
      try {
        const file = await platform().rollProjects?.open();
        if (signal.aborted) return;
        if (file) await loadProject(file, signal);
        else if (openOnStart) onCancel?.();
      } catch (error) {
        if (openOnStart && !signal.aborted) onNeedsSetup?.();
        throw error;
      }
    });
  }

  const cancelPicker = useEffectEvent(() => {
    if (openOnStart) onCancel?.();
  });
  useEffect(() => {
    const input = inputRef.current;
    const cancel = () => cancelPicker();
    input?.addEventListener('cancel', cancel);
    return () => input?.removeEventListener('cancel', cancel);
  }, []);

  const startOpen = useEffectEvent(() => {
    if (initialOpenFile) void openProject(initialOpenFile);
    else choose({ kind: 'project' });
  });
  useEffect(() => {
    if (!openOnStart) return;
    const timer = window.setTimeout(() => startOpen(), 0);
    return () => window.clearTimeout(timer);
  }, [openOnStart]);

  async function saveProject() {
    await run('Saving project…', async (signal) => {
      const ready = new Map<string, Blob | string>();
      for (const [id, thumbnail] of readyThumbnails()) {
        const value = thumbnail.blob ?? thumbnail.src;
        if (value) ready.set(id, value);
      }
      const saved = rollProjectSchema.parse(
        await embedProjectPreviews(
          { ...project, name: project.name.trim() || 'Untitled roll' },
          ready,
          previewProject.current,
          signal,
        ),
      );
      const portable = {
        ...saved,
        frames: saved.frames.map((frame) => ({
          ...frame,
          source: { ...frame.source, localPath: undefined },
        })),
      };
      const json = JSON.stringify(portable, null, 2) + '\n';
      if (new Blob([json]).size > rollProjectByteLimit)
        throw Error('This project exceeds 8 MiB.');
      const desktop = platform().rollProjects;
      const name = rollOutputName(project.name);
      const downloaded = new File([json], name, { type: 'application/json' });
      const result = desktop
        ? await desktop.save(saved, files, name)
        : await platform().saveFile(downloaded, name);
      if (result !== 'cancelled') {
        previewProject.current = saved;
        cacheRecentPreview(
          `roll:${saved.id}:saved`,
          projectRecentPreviews(saved),
        );
        if (result === 'download-started') onSavedDownload?.(saved, downloaded);
        setDirty(false);
        setMessage(
          result === 'download-started'
            ? 'Project download started.'
            : 'Project saved.',
        );
      }
    });
  }

  function applyLinks(links: ReadonlyMap<string, File>, replace: boolean) {
    if (!links.size) {
      setError(
        'No unambiguous matches found. Locate each remaining scan individually.',
      );
      return;
    }
    setFiles((previous) => new Map([...previous, ...links]));
    if (replace) {
      setProject((previous) => ({
        ...previous,
        frames: previous.frames.map((frame) => {
          const picked = links.get(frame.id);
          return picked
            ? { ...frame, source: sourceReference(picked), scan: undefined }
            : frame;
        }),
      }));
      setDirty(true);
    }
    setError('');
    setMessage(
      `${links.size} ${links.size === 1 ? 'scan linked' : 'scans linked'}.`,
    );
  }

  function receive(action: Pick, chosen: File[]) {
    const file = chosen[0];
    if (!file) return;
    switch (action.kind) {
      case 'add':
        addScans(chosen);
        break;
      case 'project':
        void openProject(file);
        break;
      case 'reference':
        setReference(file);
        break;
      case 'match':
      case 'folder':
        applyLinks(
          matchSources(
            project.frames.filter((frame) => !files.has(frame.id)),
            chosen,
          ),
          false,
        );
        break;
      case 'link':
        try {
          validateFileSize(file.size);
          applyLinks(new Map([[action.id, file]]), true);
        } catch (cause) {
          setError(errorMessage(cause, 'Could not link the scan.'));
        }
        break;
    }
  }

  async function measureStartingBrightness(
    project: RollProject,
    files: ReadonlyMap<string, RollSource>,
    signal: AbortSignal,
  ) {
    const { profile, calibration, frames } = project;
    if (!profile || !calibration || !startingTone(profile)) return;
    const sources = frames.flatMap(({ id }) => {
      const source = files.get(id);
      return source ? [source] : [];
    });
    const total = sources.length;
    if (!total) return;
    const highlights: number[] = [];
    setBrightnessProgress({ checked: 0, total });
    try {
      for (const [index, source] of sources.entries()) {
        signal.throwIfAborted();
        const highlight = await readRollSource(source)
          .then((file) =>
            measureFrameHighlight(file, profile, calibration, signal),
          )
          .catch(() => {
            signal.throwIfAborted();
            return undefined;
          });
        signal.throwIfAborted();
        if (highlight !== undefined) highlights.push(highlight);
        setBrightnessProgress({ checked: index + 1, total });
      }
      const brightness = startingRollBrightness(profile, highlights);
      if (brightness !== undefined)
        return { brightness, count: highlights.length };
    } finally {
      setBrightnessProgress(undefined);
    }
  }

  function estimateBrightness() {
    void run('Measuring roll brightness…', async (signal) => {
      const result = await measureStartingBrightness(project, files, signal);
      if (!result)
        throw Error('Could not measure brightness from the available scans.');
      setProject((previous) => ({
        ...previous,
        startingBrightness: result.brightness,
      }));
      setDirty(true);
      setMessage(
        `Starting brightness measured from ${result.count} of ${project.frames.length} scans.`,
      );
    });
  }

  function selectProfile() {
    setProject((previous) => ({
      ...previous,
      profile: colorPlus200Candidate,
      startingBrightness: undefined,
      calibration: colorPlus200EosRpCalibration,
    }));
    setDirty(true);
    setError('');
  }

  function selectFilmBase(value: string) {
    if (value === selectedBase) return;
    setProject((previous) => ({
      ...previous,
      startingBrightness: undefined,
      calibration:
        value === 'default-base' ? colorPlus200EosRpCalibration : undefined,
    }));
    setDirty(true);
    setError('');
    setMessage('');
  }

  async function applyCalibration(
    calibration: FilmCalibration,
    point: NeutralPoint,
    thumbnail: Blob,
  ) {
    if (!reference) return;
    await saveCalibrationSample(
      project.id,
      calibration,
      reference,
      point,
      thumbnail,
      referencePoint ? project.calibration : undefined,
    );
    setProject((previous) => ({
      ...previous,
      calibration,
      startingBrightness: undefined,
    }));
    closeReference();
    setDirty(true);
    setMessage('Film base applied to the roll.');
  }

  function closeReference() {
    setReference(undefined);
    setReferencePoint(undefined);
  }

  useEffect(() => {
    if (!calibration) return;
    let active = true;
    let src: string | undefined;
    void readCalibrationSample(project.id, calibration)
      .then((record) => {
        if (!active || !record) return;
        src = URL.createObjectURL(record.thumbnail);
        setSample({ rollId: project.id, calibration, record, src });
      })
      .catch(() => {
        if (active) setError('Could not load the saved calibration sample.');
      });
    return () => {
      active = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [calibration, project.id]);

  const currentSample =
    sample?.rollId === project.id && sample.calibration === calibration
      ? sample
      : undefined;

  function editCalibrationSample() {
    if (!calibration || !currentSample) return;
    void run('Opening calibration sample…', async (signal) => {
      const file = await openCalibrationSample(project.id, calibration);
      signal.throwIfAborted();
      setReferencePoint(currentSample.record.point);
      setReference(file);
    });
  }

  function removeCalibration() {
    if (!calibration) return;
    setConfirmRemoveCalibration(false);
    void run('Removing calibration…', async () => {
      await removeCalibrationSample(project.id, calibration);
      setProject((previous) => ({
        ...previous,
        calibration: undefined,
        startingBrightness: undefined,
      }));
      setDirty(true);
      setMessage('Calibration removed from the roll.');
    });
  }

  useEffect(() => {
    if (onConfirm) return;
    const updates = platform().updates;
    if (!updates) return;
    let active = true;
    const show = (
      result: Awaited<ReturnType<typeof updates.check>>,
      manual: boolean,
    ) => {
      if (!active) return;
      if (result.status === 'available') {
        setUpdate(result.release);
        setUpdateMessage('');
      } else if (manual) {
        setUpdateMessage(
          result.status === 'current'
            ? 'You’re using the latest version.'
            : 'Could not check for updates.',
        );
      }
    };
    void updates.startup?.then((result) => show(result, false));
    const unsubscribe = updates.onCheckRequested(() => {
      void updates.check().then((result) => show(result, true));
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [onConfirm]);

  const nativeFileCommand = useEffectEvent((command: 'open' | 'export') => {
    if (document.querySelector('dialog[open]')) return;
    if (command === 'open') choose({ kind: 'add' });
  });
  const nativeProjectCommand = useEffectEvent(
    (command: 'new-roll' | 'open-roll' | 'save-roll') => {
      if (document.querySelector('dialog[open]')) return;
      if (command === 'new-roll') reset();
      if (command === 'open-roll') choose({ kind: 'project' });
      if (command === 'save-roll') void saveProject();
    },
  );
  useEffect(() => {
    if (onConfirm) return;
    const unsubscribe = platform().onFileCommand?.((command) =>
      nativeFileCommand(command),
    );
    const unsubscribeRoll = platform().rollProjects?.subscribe((command) => {
      if (command !== 'roll-settings' && command !== 'close-roll')
        nativeProjectCommand(command);
    });
    return () => {
      unsubscribe?.();
      unsubscribeRoll?.();
    };
  }, [onConfirm]);
  const closeRequest = useEffectEvent(() => {
    platform().photoEditCommands?.respondToClose(
      !operation.current && confirmReplace(),
    );
  });
  useEffect(
    () =>
      onConfirm
        ? undefined
        : platform().photoEditCommands?.subscribe((command) => {
            if (command === 'request-window-close') closeRequest();
          }),
    [onConfirm],
  );
  useEffect(() => {
    if (!dirty || platform().rollProjects) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => () => operation.current?.abort(), []);
  useEffect(() => {
    const reset = () => setDragging(false);
    window.addEventListener('dragend', reset);
    window.addEventListener('blur', reset);
    return () => {
      window.removeEventListener('dragend', reset);
      window.removeEventListener('blur', reset);
    };
  }, []);

  const missing = project.frames.length - files.size;
  const supportsDefaultBase =
    project.profile?.id === colorPlus200Candidate.id &&
    project.profile.revision === colorPlus200Candidate.revision;
  const selectedBase =
    supportsDefaultBase &&
    JSON.stringify(
      rollProjectSchema.shape.calibration.parse(project.calibration),
    ) === defaultCalibrationKey
      ? 'default-base'
      : 'custom';
  const opening = busy.startsWith('Opening ');
  const savingSettings = busy === 'Applying roll settings…';
  const menu = [
    { label: 'New roll', onSelect: reset, disabled: !!busy },
    {
      label: 'Open roll…',
      onSelect: () => choose({ kind: 'project' }),
      disabled: !!busy,
    },
    {
      label: 'Add scans…',
      onSelect: () => choose({ kind: 'add' }),
      disabled: !!busy,
    },
    {
      label: 'Save roll…',
      onSelect: () => void saveProject(),
      disabled: !!busy,
    },
  ];

  return (
    <div
      hidden={openOnStart}
      className={
        openOnStart
          ? 'hidden'
          : `relative flex ${onConfirm ? 'min-h-0 flex-1' : 'h-svh'} flex-col overflow-hidden bg-app-base text-content-primary`
      }
    >
      {(opening || savingSettings) && !openOnStart && (
        <PhotoLoadingIndicator
          label={
            brightnessProgress
              ? `Measuring roll brightness… ${brightnessProgress.checked} of ${brightnessProgress.total} scans checked`
              : busy
          }
          onCancel={opening ? () => operation.current?.abort() : undefined}
        />
      )}
      {onConfirm ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-panel-border p-3">
          <h2 id="roll-setup-title" className="text-lg font-semibold">
            {initialProject
              ? 'Roll settings'
              : openOnStart
                ? 'Open roll'
                : 'Create roll'}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {!initialProject && (
              <Button
                variant="outline"
                disabled={!!busy}
                onClick={() => choose({ kind: 'project' })}
              >
                Choose roll file…
              </Button>
            )}
          </div>
        </div>
      ) : (
        <AppHeader fileMenuItems={menu}>
          <Button
            variant="outline"
            size="sm"
            disabled={!!busy}
            onClick={() => choose({ kind: 'project' })}
          >
            Open roll
          </Button>
        </AppHeader>
      )}
      <input
        type="file"
        hidden
        ref={inputRef}
        onChange={(event) => {
          const chosen = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          receive(picker.current, chosen);
        }}
      />
      <EditorWorkspace
        className="overflow-y-auto md:overflow-hidden"
        aria-label="Roll setup"
      >
        <div
          className="relative flex min-h-48 min-w-0 flex-1 flex-col gap-3 bg-workspace-base p-4 md:min-h-0"
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes('Files')) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
            setDragging(!busy);
          }}
          onDragLeave={(event) => {
            if (
              !(event.relatedTarget instanceof Node) ||
              !event.currentTarget.contains(event.relatedTarget)
            )
              setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setDragging(false);
            if (busy) return;
            const dropped = Array.from(event.dataTransfer.files);
            const file = dropped[0];
            if (dropped.length === 1 && file && isRollProjectName(file.name)) {
              if (initialProject)
                setError(
                  'Close film roll settings before opening another project.',
                );
              else void openProject(file);
            } else addScans(dropped);
          }}
        >
          {!project.frames.length ? (
            <section
              aria-label="Add scans"
              className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-panel-border p-6 text-center"
            >
              <p className="text-sm text-content-secondary">
                Drop scans here to add them to the roll.
              </p>
              <Button disabled={!!busy} onClick={() => choose({ kind: 'add' })}>
                Add scans
              </Button>
            </section>
          ) : (
            <section
              aria-label="Roll scans"
              className="min-h-0 flex-1 overflow-y-auto"
            >
              <ul
                aria-label="Roll frames"
                className="grid auto-rows-fr grid-cols-[repeat(auto-fill,minmax(min(100%,210px),1fr))] gap-3"
              >
                {project.frames.map((frame) => {
                  const file = files.get(frame.id);
                  const preview = getPreview(frame);
                  const visible = getPreview(frame, true);
                  const cached =
                    inheritedFrames.get(frame.id) === frame &&
                    inherited?.sources.get(frame.id) === file
                      ? inherited?.thumbnails?.get(frame.id)
                      : undefined;
                  return (
                    <RollGalleryItem
                      key={frame.id}
                      frame={frame}
                      blob={visible?.blob ?? cached?.blob}
                      cachedSrc={cached?.src}
                      negative={visible?.negative}
                      generation={
                        file && !preview && !validInherited.has(frame.id)
                          ? isGenerating(frame)
                            ? 'generating'
                            : 'queued'
                          : undefined
                      }
                      notice={
                        preview?.error ??
                        (preview?.negative ? 'Negative scan' : preview?.notice)
                      }
                      status={
                        !file
                          ? 'Source missing'
                          : (preview?.error ??
                            (!project.calibration
                              ? 'Loading negative…'
                              : undefined))
                      }
                      onLink={
                        (!file || preview?.error) && !busy
                          ? () => choose({ kind: 'link', id: frame.id })
                          : undefined
                      }
                      onRemove={busy ? undefined : () => removeFrame(frame.id)}
                    />
                  );
                })}
                <AddScansTile
                  disabled={!!busy}
                  onClick={() => choose({ kind: 'add' })}
                />
              </ul>
            </section>
          )}

          {dragging && <PhotoDropOverlay addToRoll />}
        </div>
        <ToolSidebar aria-label="Roll settings">
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 [&>[data-section]]:m-0 [&>*]:shrink-0">
            <SidebarSection
              id="roll-project"
              title="Roll"
              icon={<Film />}
              iconTone="photo"
            >
              <div className="space-y-3">
                <Field label="Roll name" className="w-full">
                  {(id) => (
                    <Input
                      id={id}
                      value={project.name}
                      disabled={!!busy}
                      maxLength={240}
                      onChange={(event) => {
                        const name = event.currentTarget.value;
                        setProject((previous) => ({ ...previous, name }));
                        setDirty(true);
                      }}
                      onBlur={() => {
                        setProject((previous) =>
                          previous.name.trim()
                            ? previous
                            : { ...previous, name: 'Untitled roll' },
                        );
                      }}
                    />
                  )}
                </Field>
                <Button
                  variant="outline"
                  className="h-auto w-full justify-start gap-3 px-3 py-2 text-left"
                  aria-haspopup="dialog"
                  disabled={!!busy}
                  onClick={() => setChoosingColor(true)}
                >
                  <span className="block shrink-0">
                    <FilmRollStart
                      className="block h-12 w-auto"
                      variant={project.rollColor}
                      exposures={project.frames.length}
                    />
                  </span>
                  <span>
                    <span className="block text-xs text-content-secondary">
                      Roll color
                    </span>
                    <span className="block">
                      {rollColorName(project.rollColor ?? 'film-base')}
                    </span>
                  </span>
                </Button>
              </div>
            </SidebarSection>
            <SidebarSection
              id="roll-development"
              title="Film development"
              icon={<FlaskConical />}
              iconTone="caption"
            >
              <div className="space-y-3">
                <Field label="Film profile" className="w-full">
                  {(id) => (
                    <Select
                      id={id}
                      disabled={!!busy}
                      value={project.profile?.id ?? ''}
                      placeholder="Choose a film profile"
                      onValueChange={(id) => {
                        if (id === colorPlus200Candidate.id) selectProfile();
                      }}
                      options={[
                        {
                          value: colorPlus200Candidate.id,
                          label: colorPlus200Candidate.film,
                        },
                        ...(project.profile &&
                        project.profile.id !== colorPlus200Candidate.id
                          ? [
                              {
                                value: project.profile.id,
                                label: project.profile.film,
                              },
                            ]
                          : []),
                      ]}
                    />
                  )}
                </Field>
                {project.exposureOffset !== undefined && (
                  <RangeField
                    label="Roll scan exposure correction"
                    unit="EV"
                    min={-4}
                    max={4}
                    step={0.1}
                    resetValue={0}
                    value={project.exposureOffset ?? 0}
                    disabled={!!busy}
                    onValueChange={(exposureOffset) => {
                      setProject((previous) => ({
                        ...previous,
                        exposureOffset,
                      }));
                      setDirty(true);
                    }}
                  />
                )}
              </div>
            </SidebarSection>
            <SidebarSection
              id="roll-calibration"
              title="Calibration"
              icon={<Pipette />}
              iconTone="photo"
            >
              <div className="space-y-3">
                {project.profile && (
                  <Field label="Film base" className="w-full">
                    {(id) => (
                      <Select
                        id={id}
                        disabled={!!busy}
                        value={selectedBase}
                        placeholder="Choose a calibration"
                        onValueChange={selectFilmBase}
                        options={[
                          ...(supportsDefaultBase
                            ? [
                                {
                                  value: 'default-base',
                                  label: 'Default',
                                },
                              ]
                            : []),
                          { value: 'custom', label: 'Custom' },
                        ]}
                      />
                    )}
                  </Field>
                )}
                {project.profile && selectedBase === 'custom' && (
                  <div className="space-y-2">
                    {currentSample && (
                      <Button
                        variant="outline"
                        size={null}
                        disabled={!!busy}
                        aria-label="Resample film base"
                        onClick={editCalibrationSample}
                        className="relative block w-full overflow-hidden p-0"
                      >
                        <img
                          src={currentSample.src}
                          alt=""
                          className="block h-auto w-full"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute size-2 -translate-1/2 rounded-full border border-white bg-sample-marker-base ring-1 ring-sample-marker-ring"
                          style={{
                            left: `${currentSample.record.point.x * 100}%`,
                            top: `${currentSample.record.point.y * 100}%`,
                          }}
                        />
                      </Button>
                    )}
                    {calibration && (
                      <>
                        <p className="break-all text-sm text-content-secondary">
                          {currentSample?.record.name ??
                            'Custom film base applied'}
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!!busy}
                          onClick={() => setConfirmRemoveCalibration(true)}
                        >
                          Remove calibration…
                        </Button>
                      </>
                    )}
                    {!currentSample && (
                      <div
                        aria-label="Reference scan drop area"
                        className="flex aspect-[3/2] w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-panel-border p-3 text-center focus-within:border-input-focus-ring data-[dragging=true]:border-drop-border data-[dragging=true]:ring-2 data-[dragging=true]:ring-input-focus-ring"
                        onDragOver={(event) => {
                          if (!event.dataTransfer.types.includes('Files'))
                            return;
                          event.preventDefault();
                          event.stopPropagation();
                          setDragging(false);
                          event.dataTransfer.dropEffect =
                            project.profile && !busy ? 'copy' : 'none';
                          event.currentTarget.dataset.dragging = 'true';
                        }}
                        onDragLeave={(event) => {
                          if (
                            !(event.relatedTarget instanceof Node) ||
                            !event.currentTarget.contains(event.relatedTarget)
                          )
                            delete event.currentTarget.dataset.dragging;
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          delete event.currentTarget.dataset.dragging;
                          setDragging(false);
                          if (busy || !project.profile) return;
                          const dropped = event.dataTransfer.files;
                          if (dropped.length !== 1) {
                            setError('Drop one reference scan.');
                            return;
                          }
                          setError('');
                          setReference(dropped[0]);
                        }}
                      >
                        <span className="text-sm text-content-secondary">
                          Drop a scan of unexposed film here.
                        </span>
                        <Button
                          variant="outline"
                          disabled={!!busy || !project.profile}
                          onClick={() => choose({ kind: 'reference' })}
                        >
                          Open reference scan…
                        </Button>
                      </div>
                    )}
                  </div>
                )}
                <p className="text-sm text-content-secondary">
                  {!project.profile
                    ? 'Choose a film profile to start development.'
                    : project.calibration
                      ? selectedBase === 'default-base'
                        ? 'Uses the measured EOS RP film base at ISO 100 and f/8. Reuse it with the same lens and scan light.'
                        : 'The sampled film base is saved with this roll.'
                      : 'Choose a clean patch of unexposed film in the reference scan.'}
                </p>
              </div>
            </SidebarSection>
            {project.calibration &&
              project.profile &&
              startingTone(project.profile) && (
                <SidebarSection
                  id="roll-starting-brightness"
                  title="Starting brightness"
                  icon={<Sun />}
                  iconTone="sizing"
                >
                  {brightnessProgress ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm text-content-secondary">
                          {brightnessProgress.checked} of{' '}
                          {brightnessProgress.total} scans checked
                        </p>
                        {!opening && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => operation.current?.abort()}
                          >
                            Cancel
                          </Button>
                        )}
                      </div>
                      <ProgressBar
                        label="Scans checked for starting brightness"
                        value={brightnessProgress.checked}
                        max={brightnessProgress.total}
                      />
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!!busy || files.size === 0}
                        onClick={estimateBrightness}
                      >
                        Estimate starting brightness
                      </Button>
                      {!!project.startingBrightness && (
                        <>
                          <span className="text-sm text-content-secondary">
                            {project.startingBrightness.toFixed(2)} EV
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={!!busy}
                            onClick={() => {
                              setProject((previous) => ({
                                ...previous,
                                startingBrightness: 0,
                              }));
                              setDirty(true);
                            }}
                          >
                            Clear estimate
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </SidebarSection>
              )}
            {missing > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm">
                  {missing} missing {missing === 1 ? 'scan' : 'scans'}
                </span>
                <Button
                  variant="outline"
                  disabled={!!busy}
                  onClick={() => choose({ kind: 'match' })}
                >
                  Locate files…
                </Button>
                <Button
                  variant="outline"
                  disabled={!!busy}
                  onClick={() => choose({ kind: 'folder' })}
                >
                  Locate folder…
                </Button>
              </div>
            )}
            {busy && !opening && !brightnessProgress && (
              <div className="flex flex-wrap items-center gap-2">
                <p role="status">{busy}</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => operation.current?.abort()}
                >
                  Cancel
                </Button>
              </div>
            )}
            {update && (
              <div className="flex items-center gap-2">
                <p role="status">FrameLab {update.version} is available.</p>
                <Button
                  variant="outline"
                  onClick={() => {
                    void platform()
                      .updates?.openRelease(update.url)
                      .catch(() =>
                        setUpdateMessage('Could not open the release page.'),
                      );
                  }}
                >
                  Open release
                </Button>
              </div>
            )}
            {updateMessage && (
              <p role="status" className="text-sm">
                {updateMessage}
              </p>
            )}
            {message && (
              <p role="status" className="text-sm">
                {message}
              </p>
            )}
            {error && (
              <p role="alert" className="whitespace-pre-line text-sm">
                {error}
              </p>
            )}
          </div>
          <ToolSidebarFooter className="static flex shrink-0 flex-wrap items-center justify-end gap-2">
            {onConfirm && (
              <>
                <Button
                  variant="outline"
                  disabled={!!busy}
                  onClick={() => {
                    if (dirty) setConfirmCancel(true);
                    else cancelSetup();
                  }}
                >
                  Cancel
                </Button>
                <Button
                  disabled={
                    !!busy ||
                    !project.profile ||
                    !project.calibration ||
                    (!initialProject && !project.frames.length) ||
                    missing > 0
                  }
                  onClick={() =>
                    void run(
                      initialProject
                        ? 'Applying roll settings…'
                        : 'Opening roll in FrameLab…',
                      (signal) => confirmProject(project, files, signal),
                    )
                  }
                >
                  {initialProject ? 'Apply roll settings' : 'Open roll'}
                </Button>
              </>
            )}
          </ToolSidebarFooter>
        </ToolSidebar>
      </EditorWorkspace>
      {confirmCancel && (
        <ConfirmationDialog
          title="Discard unsaved changes?"
          description="Discard the unsaved changes to this film roll?"
          confirmLabel="Discard changes"
          cancelLabel="Keep editing"
          onCancel={() => setConfirmCancel(false)}
          onConfirm={() => {
            setConfirmCancel(false);
            cancelSetup();
          }}
        />
      )}
      {choosingColor && (
        <RollColorDialog
          value={project.rollColor}
          onSelect={(rollColor) => {
            if (rollColor !== (project.rollColor ?? 'film-base')) {
              setProject((previous) => ({ ...previous, rollColor }));
              setDirty(true);
            }
            setChoosingColor(false);
          }}
          onClose={() => setChoosingColor(false)}
        />
      )}
      {confirmRemoveCalibration && (
        <ConfirmationDialog
          title="Remove custom calibration?"
          description="This removes the calibration from the roll and immediately deletes FrameLab’s local copy of the reference scan."
          confirmLabel="Remove calibration"
          confirmColor="crimson"
          onConfirm={removeCalibration}
          onCancel={() => setConfirmRemoveCalibration(false)}
        />
      )}
      {reference && project.profile && (
        <FilmBaseDialog
          file={reference}
          profile={project.profile}
          initialPoint={referencePoint}
          onApply={applyCalibration}
          onClose={closeReference}
        />
      )}
    </div>
  );
}
