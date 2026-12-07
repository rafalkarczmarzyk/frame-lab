import { useEffect, useMemo, useRef, useState } from 'react';
import {
  defaultNegativeAdjustments,
  type ColorSettings,
  type NegativeAdjustments,
  type NeutralPoint,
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
import type { HistoryStatus } from './history-controls';
import type { AnalogMetadata } from './analog-export-metadata';
import type { ColorPickerMode } from './pick-color-balance';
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

type SingleSampleMode = ColorPickerMode | 'film-base';

export type FrameEdits = {
  disabledModules?: PhotoModule[];
  autoEnableModules?: AutoEnablePhotoModule[];
  samplePoints?: Partial<Record<SingleSampleMode, NeutralPoint>>;
  adjustments?: NegativeAdjustments;
  crop?: CropSettings;
  metadata?: AnalogMetadata;
  presetId?: string;
  orientation?: PhotoOrientation;
  process?: 'color-negative';
};

// A frame snapshot is immutable and is shared by preview, thumbnails and export.
const renderSettings = new WeakMap<FrameEdits, NegativeAdjustments>();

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

function clearColorSamples(points: NonNullable<FrameEdits['samplePoints']>) {
  delete points.neutral;
  delete points['skin-tone'];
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
  const { samplePoints } = frame;
  return {
    process: frame.process ?? 'color-negative',
    disabledModules: frame.disabledModules ?? [],
    ...(frame.autoEnableModules?.length
      ? { autoEnableModules: frame.autoEnableModules }
      : {}),
    adjustments: frame.adjustments ?? defaultNegativeAdjustments,
    crop: frame.crop ? cropSettings(frame.crop) : defaultCrop,
    orientation: frame.orientation ?? originalOrientation,
    metadata: frame.metadata ?? defaultAnalogMetadata,
    ...(samplePoints && Object.keys(samplePoints).length
      ? { samplePoints }
      : {}),
  };
}

function editKey(value: FrameEdits) {
  return JSON.stringify(value, (_field, entry: unknown) =>
    entry && typeof entry === 'object' && !Array.isArray(entry)
      ? Object.fromEntries(
          Object.entries(entry).sort(([a], [b]) => a.localeCompare(b)),
        )
      : entry,
  );
}

export function editSnapshotsEqual(a: FrameEdits, b: FrameEdits) {
  return editKey(a) === editKey(b);
}

export function useFrameEdits(
  activeKey: string,
  liveKeys: readonly string[] | undefined,
  initialFrames?: ReadonlyMap<string, FrameEdits>,
) {
  const [history] = useState(
    () =>
      new EditHistorySession<FrameEdits>({
        limit: platform().configuration?.current().historyLimit,
      }),
  );
  const pending = useRef<string | undefined>(undefined);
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
    if (!liveKeys) return;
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
  }, [history, liveKeys]);

  useEffect(() => {
    if (!pending.current || pending.current === activeKey) return;
    history.commit(pending.current);
    pending.current = undefined;
  }, [activeKey, history]);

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

  function finish(cancel = false) {
    const key = pending.current;
    if (!key) return;
    pending.current = undefined;
    if (cancel) {
      history.cancel(key);
      publish(key, history.document(key));
    } else {
      history.commit(key);
      refreshHistory((revision) => revision + 1);
    }
  }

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
        const rendered =
          renderSettings.get(frame) ??
          enabledAdjustments(frame.adjustments, frame.disabledModules);
        renderSettings.set(frame, rendered);
        renderAdjustmentsByFrame.set(id, rendered);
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
        editKey(editSnapshot(frames.get(id) ?? initial)) !==
        editKey(editSnapshot(persisted ?? undefined))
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
    samplePoints: active?.samplePoints,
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
      ensure(activeKey);
      history.begin(activeKey, label);
      pending.current = activeKey;
    },
    commitEdit: () => finish(),
    cancelEdit: () => finish(true),
    pasteSettings(key: string, settings: Partial<ColorSettings>) {
      finish();
      const modules = new Set<AutoEnablePhotoModule>();
      if (conversionControls.some(([field]) => Object.hasOwn(settings, field)))
        modules.add('inversion');
      for (const { module, controls } of adjustmentSections) {
        if (controls.some(([field]) => Object.hasOwn(settings, field)))
          modules.add(module);
      }
      if (!modules.size) return;
      update(key, 'Paste settings', (frame) => {
        const previous = frame.adjustments ?? defaultNegativeAdjustments;
        const adjustments = { ...previous, ...settings };
        const disabled = frame.disabledModules?.filter(
          (module) => !modules.has(module),
        );
        const disabledModules = disabled?.length ? disabled : undefined;
        const untouched = frame.autoEnableModules?.filter(
          (module) => !modules.has(module),
        );
        const autoEnableModules = untouched?.length ? untouched : undefined;
        const next = {
          ...frame,
          adjustments,
          disabledModules,
          autoEnableModules,
        };
        const colorChanged =
          previous.temperature !== adjustments.temperature ||
          previous.tint !== adjustments.tint;
        if (!colorChanged || !frame.samplePoints) return next;
        const samplePoints = { ...frame.samplePoints };
        clearColorSamples(samplePoints);
        return { ...next, samplePoints };
      });
    },
    adjust(
      patch: Partial<NegativeAdjustments>,
      key = activeKey,
      label = 'Adjust color',
      presetId?: string,
      sample?: { mode: SingleSampleMode; point: NeutralPoint },
    ) {
      update(key, label, (frame) => {
        const previous: NegativeAdjustments =
          frame.adjustments ?? defaultNegativeAdjustments;
        const clearsCalibration =
          Object.hasOwn(patch, 'filmBase') || presetId !== undefined;
        const adjustments = {
          ...previous,
          ...(clearsCalibration
            ? { neutralGains: undefined, neutralAnalysis: undefined }
            : {}),
          ...patch,
        };
        if (
          adjustments.blackPoint === undefined &&
          adjustments.whitePoint === undefined &&
          (adjustments.midtoneGamma ?? 1) === 1
        )
          delete adjustments.tonalAnalysis;
        const colorBalanceChanged =
          previous.temperature !== adjustments.temperature ||
          previous.tint !== adjustments.tint;
        // The section reset supplies both controls, even when they are already at default.
        const replacesColorBalance =
          Object.hasOwn(patch, 'temperature') && Object.hasOwn(patch, 'tint');
        let samplePoints = frame.samplePoints;
        if (sample || samplePoints) {
          samplePoints = { ...samplePoints };
          if (Object.hasOwn(patch, 'filmBase'))
            delete samplePoints['film-base'];
          if (colorBalanceChanged || replacesColorBalance)
            clearColorSamples(samplePoints);
          if (sample) samplePoints[sample.mode] = sample.point;
        }
        const next = {
          ...frame,
          adjustments,
          ...(samplePoints ? { samplePoints } : {}),
          ...(presetId === undefined ? {} : { presetId }),
        };
        const changed: PhotoModule[] = [];
        for (const { module, controls } of adjustmentSections)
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
          previous.areaAnalysis !== adjustments.areaAnalysis ||
          previous.neutralAnalysis !== adjustments.neutralAnalysis ||
          previous.neutralGains !== adjustments.neutralGains ||
          sample?.mode === 'film-base'
        )
          changed.push('inversion');
        if (sample && sample.mode !== 'film-base') changed.push('color');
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
