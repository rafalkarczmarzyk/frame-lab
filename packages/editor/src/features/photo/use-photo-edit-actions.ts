import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { platform } from '@/lib/platform';
import type { NegativeRollFrame } from './session-state';
import { originalOrientation } from '../../../../core/src/photo-orientation';
import {
  defaultCrop,
  editSnapshotsEqual,
  type useFrameEdits,
} from './use-frame-edits';

export type PhotoEditCommand =
  | 'save-edits'
  | 'save-all-edits'
  | 'import-edits'
  | 'export-edits'
  | 'clear-edits'
  | 'request-window-close';

type Pending =
  | { kind: 'close'; id: string }
  | { kind: 'roll' | 'window' }
  | { kind: 'clear'; id: string; locations: string[] }
  | { kind: 'import'; id: string; file: File };

export function usePhotoEditActions({
  frames,
  activeId,
  edits,
  closePhoto,
  disposeRoll,
  reportError,
  reportSaved,
  requestImport,
  saveProject,
  projectDirty = false,
  blocked,
}: {
  frames: readonly NegativeRollFrame[];
  activeId: string | null;
  edits: ReturnType<typeof useFrameEdits>;
  closePhoto(id: string): void;
  disposeRoll(): void;
  reportError(error: string): void;
  reportSaved(): void;
  requestImport(): void;
  blocked: boolean;
  saveProject?: () => Promise<boolean>;
  projectDirty?: boolean;
}) {
  const operation = useRef(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending>();
  const [dialogError, setDialogError] = useState('');
  const active = frames.find(({ id }) => id === activeId);
  const dirty = edits.dirtyIds;
  const hasDirty = projectDirty || dirty.size > 0;
  const native = platform().photoEditCommands;

  const start = () => {
    if (operation.current) return false;
    operation.current = true;
    setBusy(true);
    return true;
  };
  const finish = () => {
    operation.current = false;
    setBusy(false);
  };
  const message = (error: unknown) =>
    error instanceof Error ? error.message : 'The photo edit operation failed.';
  const show = (next: Pending) => {
    setDialogError('');
    setPending(next);
  };
  const completeClose = (
    action: Extract<Pending, { kind: 'close' } | { kind: 'roll' | 'window' }>,
  ) => {
    if (action.kind === 'close') closePhoto(action.id);
    else if (action.kind === 'roll') disposeRoll();
    else native?.respondToClose(true);
    setPending(undefined);
  };
  const requestClose = (id = activeId) => {
    if (!id || blocked || operation.current) return;
    if (saveProject || dirty.has(id)) show({ kind: 'close', id });
    else closePhoto(id);
  };
  const requestRoll = () => {
    if (blocked || operation.current || (!saveProject && !frames.length)) return;
    if (saveProject && !hasDirty) completeClose({ kind: 'roll' });
    else show({ kind: 'roll' });
  };

  async function save(targets: readonly NegativeRollFrame[]) {
    const snapshots = targets.map((frame) => ({
      frame,
      snapshot: edits.snapshot(frame.id),
    }));
    const failures: string[] = [];
    for (const { frame, snapshot } of snapshots) {
      try {
        if (!frame.editStorage) throw Error('Edit storage is unavailable.');
        await frame.editStorage.write(snapshot);
        edits.markSaved(frame.id, snapshot);
      } catch (error) {
        failures.push(`${frame.photo.name}: ${message(error)}`);
      }
    }
    return failures.join('\n');
  }

  async function requestSave(all = false) {
    const targets = all
      ? frames.filter(({ id }) => dirty.has(id))
      : active
        ? [active]
        : [];
    if ((!targets.length && !saveProject) || blocked || !start()) return;
    try {
      if (saveProject) {
        await saveProject();
        return;
      }
      const failures = await save(targets);
      reportError(failures);
      if (!failures) reportSaved();
    } catch (error) {
      reportError(message(error));
    } finally {
      finish();
    }
  }

  async function requestClear() {
    if (!active?.editStorage || blocked || !start()) return;
    try {
      show({
        kind: 'clear',
        id: active.id,
        locations: saveProject ? [] : await active.editStorage.locations(),
      });
    } catch (error) {
      reportError(message(error));
    } finally {
      finish();
    }
  }

  async function download() {
    if (!active?.editStorage || blocked || !start()) return;
    try {
      await active.editStorage.download(edits.snapshot(active.id));
    } catch (error) {
      reportError(message(error));
    } finally {
      finish();
    }
  }

  async function applyImport(id: string, file: File) {
    const frame = frames.find((entry) => entry.id === id);
    if (!frame?.editStorage || !start()) return;
    try {
      const imported = await frame.editStorage.parse(file);
      if (saveProject) {
        const current = edits.snapshot(id);
        const disabled = imported.disabledModules;
        edits.applyImported(id, {
          ...current,
          crop: disabled?.includes('crop') ? defaultCrop : imported.crop,
          orientation: disabled?.includes('orientation')
            ? originalOrientation
            : imported.orientation,
          metadata: imported.metadata,
        });
      } else {
        edits.applyImported(id, imported);
      }
      setPending(undefined);
    } catch (error) {
      if (pending) setDialogError(message(error));
      else reportError(message(error));
    } finally {
      finish();
    }
  }
  function importFile(file: File, id = activeId) {
    if (!id || blocked || operation.current) return;
    if (dirty.has(id)) show({ kind: 'import', id, file });
    else void applyImport(id, file);
  }

  const onCommand = useEffectEvent((command: PhotoEditCommand) => {
    if (command === 'request-window-close') {
      if (operation.current) native?.respondToClose(false);
      else if (hasDirty) show({ kind: 'window' });
      else native?.respondToClose(true);
      return;
    }
    if (pending || document.querySelector('dialog[open]')) return;
    if (command === 'clear-edits') void requestClear();
    else if (command === 'export-edits') {
      if (!saveProject) void download();
    } else if (command === 'import-edits') {
      if (active?.editStorage && !blocked && !operation.current)
        requestImport();
    } else void requestSave(command === 'save-all-edits');
  });
  const windowShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.key.toLowerCase() !== 's' ||
      !(event.metaKey || event.ctrlKey) ||
      event.altKey
    )
      return;
    event.preventDefault();
    if (!event.repeat)
      onCommand(event.shiftKey ? 'save-all-edits' : 'save-edits');
  });
  useEffect(() => {
    const commands = platform().photoEditCommands;
    if (commands) return commands.subscribe((command) => onCommand(command));
    const keydown = (event: KeyboardEvent) => windowShortcut(event);
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, []);
  useEffect(() => {
    if (!hasDirty || platform().photoEditCommands) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasDirty]);
  const canEdit = (!!saveProject || !!active?.editStorage) && !busy && !blocked;
  useEffect(() => {
    platform().photoEditCommands?.updateMenu({
      active: canEdit,
      canImport: !!active?.editStorage && !busy && !blocked,
      dirty: hasDirty && !blocked && !busy,
      roll: !!saveProject && !blocked && !busy,
    });
  }, [active, canEdit, hasDirty, blocked, busy, saveProject]);

  const target =
    pending && 'id' in pending
      ? frames.find(({ id }) => id === pending.id)
      : undefined;
  const dirtyTargets =
    pending?.kind === 'close'
      ? target && dirty.has(target.id)
        ? [target]
        : []
      : frames.filter(({ id }) => dirty.has(id));
  function cancel() {
    if (pending?.kind === 'window') native?.respondToClose(false);
    setPending(undefined);
  }
  async function confirm() {
    if (!pending) return;
    if (pending.kind === 'import') return applyImport(pending.id, pending.file);
    if (pending.kind !== 'clear') return completeClose(pending);
    if (!target?.editStorage || !start()) return;
    setDialogError('');
    try {
      if (!saveProject) await target.editStorage.remove(pending.locations);
      edits.clear(target.id);
      setPending(undefined);
    } catch (error) {
      setDialogError(message(error));
    } finally {
      finish();
    }
  }
  async function saveAndClose() {
    if (
      !pending ||
      pending.kind === 'clear' ||
      pending.kind === 'import' ||
      !start()
    )
      return;
    setDialogError('');
    try {
      const closing =
        pending.kind === 'close'
          ? frames.filter(({ id }) => id === pending.id)
          : frames;
      const before = closing.map(({ id }) => ({
        id,
        snapshot: edits.snapshot(id),
      }));
      if (saveProject && !(await saveProject())) return;
      const failures = saveProject ? '' : await save(dirtyTargets);
      if (failures) setDialogError(failures);
      else if (
        before.some(
          ({ id, snapshot }) =>
            !editSnapshotsEqual(edits.snapshot(id), snapshot),
        )
      )
        setDialogError(
          'Edits changed during the save. Save the latest edits to continue.',
        );
      else {
        if (dirtyTargets.length && pending.kind !== 'window') reportSaved();
        completeClose(pending);
      }
    } catch (error) {
      setDialogError(message(error));
    } finally {
      finish();
    }
  }

  return {
    active,
    canEdit,
    hasDirty,
    busy,
    pending,
    target,
    dirtyTargets,
    dialogError,
    requestClose,
    requestRoll,
    requestSave,
    requestClear,
    download,
    importFile,
    cancel,
    confirm,
    saveAndClose,
  };
}
