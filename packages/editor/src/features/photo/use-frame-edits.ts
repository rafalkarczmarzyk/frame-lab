import { useEffect, useMemo, useRef, useState } from 'react';
import {
  defaultNegativeAdjustments,
  type NegativeAdjustments,
  type NeutralPoint,
} from '../../../../core/src/color-negative';
import { fullCrop, type CropRect } from '../../../../core/src/frame-crop';
import { platform } from '@/lib/platform';
import {
  originalOrientation,
  type PhotoOrientation,
} from '../../../../core/src/photo-orientation';
import { EditHistorySession } from './edit-history';
import type { HistoryStatus } from './history-controls';
import type { AnalogMetadata } from './analog-export-metadata';
import type { ColorPickerMode } from './pick-color-balance';

export type CropSettings = {
  rect: CropRect;
  proportion: string;
  swapped: boolean;
  angle: number;
};

export const defaultCrop: CropSettings = {
  rect: fullCrop,
  proportion: 'free',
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
  samplePoints?: Partial<Record<SingleSampleMode, NeutralPoint>>;
  adjustments?: NegativeAdjustments;
  crop?: CropSettings;
  metadata?: AnalogMetadata;
  presetId?: string;
  orientation?: PhotoOrientation;
  process?: 'color-negative' | 'none';
};

const emptyStatus: HistoryStatus = {
  canUndo: false,
  canRedo: false,
  truncated: false,
};
export const emptyFrame: FrameEdits = {
  adjustments: defaultNegativeAdjustments,
  crop: defaultCrop,
  metadata: defaultAnalogMetadata,
  orientation: originalOrientation,
  process: 'color-negative',
};

export function editSnapshot(frame: FrameEdits = emptyFrame): FrameEdits {
  const { presetId: _presetId, samplePoints, ...edits } = frame;
  return {
    ...emptyFrame,
    ...edits,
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
  const [saved, setSaved] = useState(() => new Map<string, FrameEdits>());
  const [imports, setImports] = useState(() => new Map<string, FrameEdits>());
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
    setSaved((previous) =>
      [...previous.keys()].some((id) => !retained.has(id))
        ? new Map([...previous].filter(([id]) => retained.has(id)))
        : previous,
    );
    setImports((previous) =>
      [...previous.keys()].some((id) => !retained.has(id))
        ? new Map([...previous].filter(([id]) => retained.has(id)))
        : previous,
    );
    if (pending.current && !retained.has(pending.current))
      pending.current = undefined;
    if (next.size !== current.current.size) {
      current.current = next;
      setFrames(next);
    }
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
        current.current.get(key) ??
          imports.get(key) ??
          initialFrames?.get(key) ??
          emptyFrame,
      );
      publish(
        key,
        current.current.get(key) ??
          imports.get(key) ??
          initialFrames?.get(key) ??
          emptyFrame,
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
      current.current.get(key) ??
      imports.get(key) ??
      initialFrames?.get(key) ??
      emptyFrame;
    const next = change(previous);
    if (JSON.stringify(previous) === JSON.stringify(next)) return;
    ensure(key);
    if (pending.current === key) history.update(key, next);
    else history.record(key, next, label);
    publish(key, next);
  }

  const exportEdits = useMemo(() => {
    const frameAdjustments = new Map<string, NegativeAdjustments>();
    const crops = new Map<string, CropSettings>();
    const processes = new Map<string, NonNullable<FrameEdits['process']>>();
    const orientations = new Map<string, PhotoOrientation>();
    const metadataByFrame = new Map<string, AnalogMetadata>();
    for (const [id, frame] of new Map([
      ...(initialFrames ?? []),
      ...imports,
      ...frames,
    ])) {
      if (frame.adjustments) frameAdjustments.set(id, frame.adjustments);
      if (frame.crop) crops.set(id, frame.crop);
      if (frame.process) processes.set(id, frame.process);
      if (frame.orientation) orientations.set(id, frame.orientation);
      if (frame.metadata) metadataByFrame.set(id, frame.metadata);
    }
    return {
      frameAdjustments,
      crops,
      metadataByFrame,
      processes,
      orientations,
    };
  }, [frames, imports, initialFrames]);
  const active =
    frames.get(activeKey) ??
    imports.get(activeKey) ??
    initialFrames?.get(activeKey);
  const dirtyIds = useMemo(
    () =>
      new Set(
        (liveKeys ?? []).filter(
          (id) =>
            editKey(
              editSnapshot(
                frames.get(id) ?? imports.get(id) ?? initialFrames?.get(id),
              ),
            ) !==
            editKey(
              editSnapshot(
                saved.get(id) ?? imports.get(id) ?? initialFrames?.get(id),
              ),
            ),
        ),
      ),
    [frames, imports, initialFrames, liveKeys, saved],
  );
  const adjustments: NegativeAdjustments =
    active?.adjustments ?? defaultNegativeAdjustments;

  return {
    ...exportEdits,
    dirtyIds,
    snapshot(id: string) {
      return editSnapshot(
        current.current.get(id) ?? imports.get(id) ?? initialFrames?.get(id),
      );
    },
    markSaved(id: string, snapshot: FrameEdits) {
      setSaved((previous) => new Map(previous).set(id, snapshot));
    },
    restoreSaved(id: string, snapshot: FrameEdits) {
      finish();
      history.reset(id, snapshot);
      setImports((previous) => new Map(previous).set(id, snapshot));
      publish(id, snapshot);
      setSaved((previous) => new Map(previous).set(id, snapshot));
    },
    clear(id: string) {
      finish();
      update(id, 'Clear all edits', () => emptyFrame);
      setSaved((previous) => new Map(previous).set(id, emptyFrame));
    },
    process: active?.process ?? 'color-negative',
    setProcess(process: NonNullable<FrameEdits['process']>) {
      finish();
      update(activeKey, 'Change inversion', (frame) => ({ ...frame, process }));
    },
    adjustments,
    samplePoints: active?.samplePoints,
    crop: active?.crop ?? defaultCrop,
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
    adjust(
      patch: Partial<NegativeAdjustments>,
      key = activeKey,
      label = 'Adjust color',
      presetId?: string,
      sample?: { mode: SingleSampleMode; point: NeutralPoint },
    ) {
      update(key, label, (frame) => {
        const previous = frame.adjustments ?? defaultNegativeAdjustments;
        const clearsCalibration =
          Object.hasOwn(patch, 'filmBase') ||
          presetId !== undefined ||
          label === 'Paste settings';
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
        let samplePoints = frame.samplePoints;
        if (sample || samplePoints) {
          samplePoints = { ...samplePoints };
          if (Object.hasOwn(patch, 'filmBase'))
            delete samplePoints['film-base'];
          if (
            presetId !== undefined ||
            label === 'Paste settings' ||
            (sample && sample.mode !== 'film-base')
          ) {
            delete samplePoints.neutral;
            delete samplePoints['skin-tone'];
          }
          if (sample) samplePoints[sample.mode] = sample.point;
        }
        const next = {
          ...frame,
          adjustments,
          ...(samplePoints ? { samplePoints } : {}),
          ...(presetId === undefined ? {} : { presetId }),
        };
        return JSON.stringify(frame) === JSON.stringify(next) ? frame : next;
      });
    },
    updateAnalogMetadata(patch: Partial<AnalogMetadata>) {
      update(activeKey, 'Edit metadata', (frame) => {
        const previous = frame.metadata ?? defaultAnalogMetadata;
        const metadata = { ...previous, ...patch };
        return JSON.stringify(previous) === JSON.stringify(metadata)
          ? frame
          : { ...frame, metadata };
      });
    },
    setCrop(crop: CropSettings) {
      update(activeKey, 'Crop', (frame) =>
        JSON.stringify(frame.crop ?? defaultCrop) === JSON.stringify(crop)
          ? frame
          : { ...frame, crop },
      );
    },
    orient(orientation: PhotoOrientation, label: string) {
      const previous =
        (
          current.current.get(activeKey) ??
          imports.get(activeKey) ??
          initialFrames?.get(activeKey)
        )?.orientation ?? originalOrientation;
      if (
        previous.mirrored === orientation.mirrored &&
        previous.quarterTurns === orientation.quarterTurns
      )
        return;
      finish();
      update(activeKey, label, (frame) => ({ ...frame, orientation }));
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
