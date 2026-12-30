import { clearedPhotoSamples } from './photo-sample-replacement';
import {
  copySettingGroups,
  rollCopySettingGroups,
  type CopiedPhotoSettings,
} from './copy-photo-settings';
import { defaultVignette } from '../../../../core/src/vignette';
import { defaultRawDecoder } from '../../../../core/src/raw-preview-match';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import {
  defaultNegativeAdjustments,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import {
  autoEnablePhotoModules,
  enabledAdjustments,
  photoModules,
  type PhotoModule,
  type AutoEnablePhotoModule,
} from '../../../../core/src/photo-modules';
import { fullCrop, type CropRect } from '../../../../core/src/frame-crop';
import { platform } from '@/lib/platform';
import {
  originalOrientation,
  orientationFlips,
  type PhotoOrientation,
} from '../../../../core/src/photo-orientation';
import { EditHistorySession } from './edit-history';
import type { RollHistoryStep } from '../roll/use-roll-history';
import type { HistoryStatus } from './history-controls';
import type { AnalogMetadata } from './analog-export-metadata';
import { adjustmentSections, conversionControls } from './adjustment-sections';

export type CropSettings = {
  rect: CropRect;
  proportion: string;
  swapped: boolean;
  angle: number;
};

export const defaultCrop: CropSettings = {
  rect: fullCrop,
  proportion: 'original',
  swapped: false,
  angle: 0,
};

const defaultAnalogMetadata: AnalogMetadata = {
  enabled: false,
  camera: '',
  lens: '',
  film: '',
  author: '',
  capturedAt: '',
};

export type FrameEdits = {
  disabledModules?: PhotoModule[];
  autoEnableModules?: AutoEnablePhotoModule[];
  adjustments?: NegativeAdjustments;
  crop?: CropSettings;
  metadata?: AnalogMetadata;
  presetId?: string;
  orientation?: PhotoOrientation;
  process?: 'color-negative';
};

// Render settings depend on the corrections and their bypass switches.
const renderSettings = new WeakMap<
  NegativeAdjustments,
  Map<string, NegativeAdjustments>
>();
const snapshotKeys = new WeakMap<FrameEdits, string>();

function effectiveAdjustments(frame: FrameEdits) {
  const adjustments = frame.adjustments ?? defaultNegativeAdjustments;
  const mask = photoModules
    .filter(
      (id) =>
        id !== 'crop' &&
        id !== 'orientation' &&
        frame.disabledModules?.includes(id),
    )
    .join(',');
  if (!mask) return adjustments;
  let revisions = renderSettings.get(adjustments);
  if (!revisions) {
    revisions = new Map();
    renderSettings.set(adjustments, revisions);
  }
  const cached = revisions.get(mask);
  if (cached) return cached;
  const effective = enabledAdjustments(adjustments, frame.disabledModules);
  revisions.set(mask, effective);
  return effective;
}

const emptyStatus: HistoryStatus = {
  canUndo: false,
  canRedo: false,
  truncated: false,
};
export const emptyFrame: FrameEdits = {
  disabledModules: [...photoModules],
  autoEnableModules: [...autoEnablePhotoModules],
  adjustments: defaultNegativeAdjustments,
  crop: defaultCrop,
  metadata: defaultAnalogMetadata,
  orientation: originalOrientation,
  process: 'color-negative',
};

function enableOnFirstEdit(
  frame: FrameEdits,
  changed: readonly AutoEnablePhotoModule[],
) {
  const autoEnable = frame.autoEnableModules;
  if (!autoEnable?.some((module) => changed.includes(module))) return frame;
  const activated = new Set<AutoEnablePhotoModule>(
    autoEnable.filter((module) => changed.includes(module)),
  );
  const autoEnableModules = autoEnable.filter(
    (module) => !activated.has(module),
  );
  const disabledModules = frame.disabledModules?.filter(
    (module) => !activated.has(module),
  );
  return {
    ...frame,
    autoEnableModules: autoEnableModules?.length
      ? autoEnableModules
      : undefined,
    disabledModules: disabledModules?.length ? disabledModules : undefined,
    ...(activated.has('metadata')
      ? {
          metadata: {
            ...(frame.metadata ?? defaultAnalogMetadata),
            enabled: true,
          },
        }
      : {}),
  };
}

function cropSettings({
  rect,
  angle,
  proportion,
  swapped,
}: CropSettings): CropSettings {
  // A crop draft also has a frame key used by the workspace.
  return { rect, angle, proportion, swapped };
}

export function editSnapshot(frame: FrameEdits = emptyFrame): FrameEdits {
  return {
    process: frame.process ?? 'color-negative',
    disabledModules: photoModules.filter((id) =>
      frame.disabledModules?.includes(id),
    ),
    ...(frame.autoEnableModules?.length
      ? {
          autoEnableModules: autoEnablePhotoModules.filter((id) =>
            frame.autoEnableModules?.includes(id),
          ),
        }
      : {}),
    adjustments: frame.adjustments ?? defaultNegativeAdjustments,
    crop: frame.crop ? cropSettings(frame.crop) : defaultCrop,
    orientation: frame.orientation ?? originalOrientation,
    metadata: frame.metadata ?? defaultAnalogMetadata,
  };
}

function editKey(value: FrameEdits) {
  const cached = snapshotKeys.get(value);
  if (cached !== undefined) return cached;
  const key = JSON.stringify(editSnapshot(value), (_field, entry: unknown) =>
    entry && typeof entry === 'object' && !Array.isArray(entry)
      ? Object.fromEntries(
          Object.entries(entry).sort(([a], [b]) => a.localeCompare(b)),
        )
      : entry,
  );
  snapshotKeys.set(value, key);
  return key;
}

export function editSnapshotsEqual(a: FrameEdits, b: FrameEdits) {
  return editKey(a) === editKey(b);
}

export function useFrameEdits(
  activeKey: string,
  liveKeys: readonly string[] | undefined,
  initialFrames?: ReadonlyMap<string, FrameEdits>,
  recordRollStep?: (step: RollHistoryStep) => void,
) {
  const [history] = useState(
    () =>
      new EditHistorySession<FrameEdits>({
        limit: platform().configuration?.current().historyLimit,
      }),
  );
  const pending = useRef<string | undefined>(undefined);
  const pendingRollEdit = useRef<
    { before: FrameEdits; label: string } | undefined
  >(undefined);
  const [frames, setFrames] = useState(() => new Map<string, FrameEdits>());
  const current = useRef(frames);
  // A null override records that the saved edits loaded at open were removed.
  const [saved, setSaved] = useState(
    () => new Map<string, FrameEdits | null>(),
  );
  const [, refreshHistory] = useState(0);

  useEffect(() => {
    const configuration = platform().configuration;
    return configuration?.subscribe(() => {
      history.setLimit(configuration.current().historyLimit);
      refreshHistory((revision) => revision + 1);
    });
  }, [history]);

  useEffect(() => {
    if (!liveKeys || recordRollStep) return;
    const retained = new Set(liveKeys);
    const next = new Map(current.current);
    for (const id of next.keys()) {
      if (retained.has(id)) continue;
      history.remove(id);
      next.delete(id);
    }
    if (pending.current && !retained.has(pending.current))
      pending.current = undefined;
    if (next.size !== current.current.size) {
      current.current = next;
      setFrames(next);
    }
    const cleanup = requestAnimationFrame(() =>
      setSaved((previous) =>
        [...previous.keys()].some((id) => !retained.has(id))
          ? new Map([...previous].filter(([id]) => retained.has(id)))
          : previous,
      ),
    );
    return () => cancelAnimationFrame(cleanup);
  }, [history, liveKeys, recordRollStep]);

  function publish(key: string, frame: FrameEdits) {
    current.current = new Map(current.current).set(key, frame);
    setFrames(current.current);
  }

  function ensure(key: string) {
    if (!history.has(key)) {
      history.reset(
        key,
        current.current.get(key) ?? initialFrames?.get(key) ?? emptyFrame,
      );
      publish(
        key,
        current.current.get(key) ?? initialFrames?.get(key) ?? emptyFrame,
      );
    }
  }

  function recordFrameStep(
    key: string,
    label: string,
    before: FrameEdits,
    after: FrameEdits,
  ) {
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    recordRollStep?.({
      label,
      undo: () => publish(key, before),
      redo: () => publish(key, after),
    });
  }

  function finish(cancel = false) {
    const key = pending.current;
    if (!key) return;
    pending.current = undefined;
    const rollEdit = pendingRollEdit.current;
    pendingRollEdit.current = undefined;
    if (rollEdit) {
      if (cancel) publish(key, rollEdit.before);
      else
        recordFrameStep(
          key,
          rollEdit.label,
          rollEdit.before,
          current.current.get(key) ?? rollEdit.before,
        );
      return;
    }
    if (cancel) {
      history.cancel(key);
      publish(key, history.document(key));
    } else {
      history.commit(key);
      refreshHistory((revision) => revision + 1);
    }
  }

  const finishSelectionEdit = useEffectEvent(() => finish());
  useEffect(() => {
    if (pending.current && pending.current !== activeKey) finishSelectionEdit();
  }, [activeKey]);

  function update(
    key: string,
    label: string,
    change: (frame: FrameEdits) => FrameEdits,
  ) {
    if (liveKeys && !liveKeys.includes(key)) return;
    const previous =
      current.current.get(key) ?? initialFrames?.get(key) ?? emptyFrame;
    const next = change(previous);
    if (JSON.stringify(previous) === JSON.stringify(next)) return;
    if (recordRollStep) {
      if (pending.current !== key) recordFrameStep(key, label, previous, next);
      publish(key, next);
      return;
    }
    ensure(key);
    if (pending.current === key) history.update(key, next);
    else history.record(key, next, label);
    publish(key, next);
  }

  const exportEdits = useMemo(() => {
    const renderAdjustmentsByFrame = new Map<string, NegativeAdjustments>();
    const crops = new Map<string, CropSettings>();
    const orientations = new Map<string, PhotoOrientation>();
    const metadataByFrame = new Map<string, AnalogMetadata>();
    const ids =
      liveKeys ?? new Set([...(initialFrames?.keys() ?? []), ...frames.keys()]);
    for (const id of ids) {
      const frame = frames.get(id) ?? initialFrames?.get(id) ?? emptyFrame;
      if (frame.adjustments || frame.disabledModules?.length) {
        renderAdjustmentsByFrame.set(id, effectiveAdjustments(frame));
      }
      if (frame.crop && !frame.disabledModules?.includes('crop'))
        crops.set(id, frame.crop);
      if (frame.orientation && !frame.disabledModules?.includes('orientation'))
        orientations.set(id, frame.orientation);
      if (frame.metadata) metadataByFrame.set(id, frame.metadata);
    }
    return {
      renderAdjustmentsByFrame,
      crops,
      metadataByFrame,
      orientations,
    };
  }, [frames, initialFrames, liveKeys]);
  const active =
    frames.get(activeKey) ?? initialFrames?.get(activeKey) ?? emptyFrame;
  const { dirtyIds, savedIds } = useMemo(() => {
    const dirtyIds = new Set<string>();
    const savedIds = new Set<string>();
    for (const id of liveKeys ?? []) {
      const initial = initialFrames?.get(id);
      const savedOverride = saved.get(id);
      const persisted = savedOverride === undefined ? initial : savedOverride;
      if (persisted) savedIds.add(id);
      if (
        editKey(frames.get(id) ?? initial ?? emptyFrame) !==
        editKey(persisted ?? emptyFrame)
      ) {
        dirtyIds.add(id);
      }
    }
    return { dirtyIds, savedIds };
  }, [frames, initialFrames, liveKeys, saved]);
  const adjustments: NegativeAdjustments =
    active?.adjustments ?? defaultNegativeAdjustments;

  return {
    ...exportEdits,
    dirtyIds,
    savedIds,
    resetSession() {
      pending.current = undefined;
      pendingRollEdit.current = undefined;
      history.clear();
      current.current = new Map();
      setFrames(current.current);
      setSaved(new Map());
    },
    snapshot(id: string) {
      return editSnapshot(current.current.get(id) ?? initialFrames?.get(id));
    },
    markSaved(id: string, snapshot: FrameEdits) {
      setSaved((previous) => new Map(previous).set(id, snapshot));
    },
    applyImported(id: string, snapshot: FrameEdits) {
      finish();
      update(id, 'Import edits', () => snapshot);
    },
    clear(id: string) {
      finish();
      update(id, 'Clear all edits', () => emptyFrame);
      if (!recordRollStep)
        setSaved((previous) => new Map(previous).set(id, null));
    },
    process: active?.process ?? 'color-negative',
    setProcess(process: NonNullable<FrameEdits['process']>) {
      finish();
      update(activeKey, 'Change conversion type', (frame) =>
        (frame.process ?? 'color-negative') === process
          ? frame
          : enableOnFirstEdit({ ...frame, process }, ['inversion']),
      );
    },
    adjustments,
    renderAdjustments:
      exportEdits.renderAdjustmentsByFrame.get(activeKey) ?? adjustments,
    disabledModules: active?.disabledModules,
    setModuleEnabled(id: PhotoModule, enabled: boolean, title: string) {
      finish();
      update(
        activeKey,
        `${enabled ? 'Enable' : 'Disable'} ${title}`,
        (frame) => {
          const disabled = new Set(frame.disabledModules);
          if (enabled) disabled.delete(id);
          else disabled.add(id);
          const autoEnableModules = frame.autoEnableModules?.filter(
            (module) => module !== id,
          );
          return {
            ...frame,
            autoEnableModules: autoEnableModules?.length
              ? autoEnableModules
              : undefined,
            disabledModules: disabled.size
              ? photoModules.filter((module) => disabled.has(module))
              : undefined,
          };
        },
      );
    },
    crop: exportEdits.crops.get(activeKey) ?? defaultCrop,
    savedCrop: active?.crop ?? defaultCrop,
    savedOrientation: active?.orientation ?? originalOrientation,
    analogMetadata: active?.metadata ?? defaultAnalogMetadata,
    presetId: active?.presetId,
    historyStatus: history.has(activeKey)
      ? history.status(activeKey)
      : emptyStatus,
    restoreHistory(direction: 'undo' | 'redo') {
      finish();
      if (!history.has(activeKey)) return;
      const status = history.status(activeKey);
      if (!(direction === 'undo' ? status.canUndo : status.canRedo)) return;
      publish(activeKey, history[direction](activeKey));
    },
    beginEdit(label: string) {
      if (liveKeys && !liveKeys.includes(activeKey)) return;
      finish();
      if (recordRollStep) {
        pendingRollEdit.current = {
          before:
            current.current.get(activeKey) ??
            initialFrames?.get(activeKey) ??
            emptyFrame,
          label,
        };
      } else {
        ensure(activeKey);
        history.begin(activeKey, label);
      }
      pending.current = activeKey;
    },
    commitEdit: () => finish(),
    cancelEdit: () => finish(true),
    pasteSettings(
      key: string,
      settings: CopiedPhotoSettings,
      rawTarget: boolean,
      rollFrame = false,
    ) {
      finish();
      const {
        crop,
        orientation,
        metadata,
        process,
        matchEmbeddedJpeg,
        baselineExposure,
        vignetteBounds,
        vignetteCorrection,
        ...copiedAdjustments
      } = settings;
      const modules = new Set(
        (rollFrame ? rollCopySettingGroups : copySettingGroups).flatMap(
          ({ module, controls }) =>
            module && controls.some(([field]) => Object.hasOwn(settings, field))
              ? [module]
              : [],
        ),
      );
      const copyRaw =
        rawTarget &&
        (matchEmbeddedJpeg !== undefined || baselineExposure !== undefined);
      if (!modules.size && !copyRaw) return false;
      update(key, 'Paste settings', (frame) => {
        const previous: NegativeAdjustments =
          frame.adjustments ?? defaultNegativeAdjustments;
        const rawDecoder = previous.rawDecoder ?? defaultRawDecoder;
        const adjustments = {
          ...previous,
          ...copiedAdjustments,
          ...(vignetteBounds || vignetteCorrection
            ? {
                vignette: {
                  ...(previous.vignette ?? defaultVignette),
                  ...vignetteCorrection,
                  ...(vignetteBounds ? { bounds: vignetteBounds } : {}),
                },
              }
            : {}),
          ...(copyRaw
            ? {
                rawDecoder: {
                  matchEmbeddedJpeg:
                    matchEmbeddedJpeg ?? rawDecoder.matchEmbeddedJpeg,
                  baselineExposure:
                    baselineExposure ?? rawDecoder.baselineExposure,
                },
              }
            : {}),
          ...clearedPhotoSamples(copiedAdjustments),
        };
        const disabled = frame.disabledModules?.filter(
          (module) => !modules.has(module),
        );
        const untouched = frame.autoEnableModules?.filter(
          (module) => !modules.has(module),
        );
        return {
          ...frame,
          adjustments,
          ...(Object.hasOwn(settings, 'crop')
            ? { crop: crop ?? defaultCrop }
            : {}),
          ...(orientation ? { orientation } : {}),
          ...(process ? { process } : {}),
          ...(metadata
            ? {
                metadata: {
                  ...defaultAnalogMetadata,
                  ...frame.metadata,
                  ...metadata,
                  enabled: true,
                },
              }
            : {}),
          disabledModules: disabled?.length ? disabled : undefined,
          autoEnableModules: untouched?.length ? untouched : undefined,
        };
      });
      return true;
    },
    adjust(
      patch: Partial<NegativeAdjustments>,
      key = activeKey,
      label = 'Adjust color',
      presetId?: string,
    ) {
      update(key, label, (frame) => {
        const previous: NegativeAdjustments =
          frame.adjustments ?? defaultNegativeAdjustments;
        const adjustments = {
          ...previous,
          ...clearedPhotoSamples(patch),
          ...patch,
        };
        const next = {
          ...frame,
          adjustments,
          ...(presetId === undefined ? {} : { presetId }),
        };
        const changed: PhotoModule[] = [];
        for (const { module, controls } of Object.values(adjustmentSections))
          if (
            controls.some(([field]) => previous[field] !== adjustments[field])
          )
            changed.push(module);
        if (
          previous.blackPoint !== adjustments.blackPoint ||
          previous.whitePoint !== adjustments.whitePoint ||
          previous.midtoneGamma !== adjustments.midtoneGamma
        )
          changed.push('input-levels');
        if (
          conversionControls.some(
            ([field]) => previous[field] !== adjustments[field],
          ) ||
          previous.filmBase !== adjustments.filmBase ||
          previous.filmBasePoint !== adjustments.filmBasePoint ||
          previous.analysisArea !== adjustments.analysisArea ||
          previous.neutralPoints !== adjustments.neutralPoints
        )
          changed.push('inversion');
        if (previous.colorSample !== adjustments.colorSample)
          changed.push('color');
        if (previous.vignette !== adjustments.vignette)
          changed.push('vignette');
        return enableOnFirstEdit(next, changed);
      });
    },
    updateAnalogMetadata(patch: Partial<AnalogMetadata>) {
      const explicitSwitch = Object.hasOwn(patch, 'enabled');
      if (explicitSwitch) finish();
      update(activeKey, 'Edit metadata', (frame) => {
        const previous = frame.metadata ?? defaultAnalogMetadata;
        const metadata = { ...previous, ...patch };
        if (explicitSwitch) {
          const untouched = frame.autoEnableModules?.filter(
            (module) => module !== 'metadata',
          );
          return {
            ...frame,
            metadata,
            autoEnableModules: untouched?.length ? untouched : undefined,
          };
        }
        return JSON.stringify(previous) === JSON.stringify(metadata)
          ? frame
          : enableOnFirstEdit({ ...frame, metadata }, ['metadata']);
      });
    },
    setCrop(crop: CropSettings) {
      const settings = cropSettings(crop);
      update(activeKey, 'Crop', (frame) =>
        JSON.stringify(cropSettings(frame.crop ?? defaultCrop)) ===
        JSON.stringify(settings)
          ? frame
          : enableOnFirstEdit({ ...frame, crop: settings }, ['crop']),
      );
    },
    orient(orientation: PhotoOrientation, label: string) {
      const previous =
        (current.current.get(activeKey) ?? initialFrames?.get(activeKey))
          ?.orientation ?? originalOrientation;
      if (
        previous.mirrored === orientation.mirrored &&
        previous.quarterTurns === orientation.quarterTurns &&
        orientationFlips(previous).vertical ===
          orientationFlips(orientation).vertical
      )
        return;
      finish();
      update(activeKey, label, (frame) =>
        enableOnFirstEdit({ ...frame, orientation }, ['orientation']),
      );
    },
    selectPreset(presetId: string) {
      if (liveKeys && !liveKeys.includes(activeKey)) return;
      ensure(activeKey);
      const frame = { ...current.current.get(activeKey), presetId };
      finish();
      history.observe(activeKey, frame);
      publish(activeKey, frame);
    },
  };
}
