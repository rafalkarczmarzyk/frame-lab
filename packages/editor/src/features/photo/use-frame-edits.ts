import { useEffect, useMemo, useState } from 'react';
import {
  defaultNegativeAdjustments,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import { fullCrop, type CropRect } from '../../../../core/src/frame-crop';
import type { AnalogMetadata } from './analog-export-metadata';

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

type FrameEdits = {
  adjustments?: NegativeAdjustments;
  crop?: CropSettings;
  metadata?: AnalogMetadata;
  presetId?: string;
};

export function useFrameEdits(activeKey: string, liveKeys?: readonly string[]) {
  const [frames, setFrames] = useState(() => new Map<string, FrameEdits>());
  useEffect(() => {
    if (!liveKeys) return;
    const retained = new Set(liveKeys);
    const frame = requestAnimationFrame(() => {
      setFrames((previous) => {
        const next = new Map(
          [...previous].filter(([key]) => retained.has(key)),
        );
        return next.size === previous.size ? previous : next;
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [liveKeys]);

  function update(key: string, change: (frame: FrameEdits) => FrameEdits) {
    if (liveKeys && !liveKeys.includes(key)) return;
    setFrames((previous) =>
      new Map(previous).set(key, change(previous.get(key) ?? {})),
    );
  }

  const exportEdits = useMemo(() => {
    const frameAdjustments = new Map<string, NegativeAdjustments>();
    const crops = new Map<string, CropSettings>();
    const metadataByFrame = new Map<string, AnalogMetadata>();
    for (const [id, frame] of frames) {
      if (frame.adjustments) frameAdjustments.set(id, frame.adjustments);
      if (frame.crop) crops.set(id, frame.crop);
      if (frame.metadata) metadataByFrame.set(id, frame.metadata);
    }
    return { frameAdjustments, crops, metadataByFrame };
  }, [frames]);
  const active = frames.get(activeKey);
  const adjustments: NegativeAdjustments =
    active?.adjustments ?? defaultNegativeAdjustments;

  return {
    ...exportEdits,
    adjustments,
    crop: active?.crop ?? defaultCrop,
    analogMetadata: active?.metadata ?? defaultAnalogMetadata,
    presetId: active?.presetId,
    adjust(patch: Partial<NegativeAdjustments>, key = activeKey) {
      update(key, (frame) => ({
        ...frame,
        adjustments: {
          ...(frame.adjustments ?? defaultNegativeAdjustments),
          ...patch,
        },
      }));
    },
    updateAnalogMetadata(patch: Partial<AnalogMetadata>) {
      update(activeKey, (frame) => ({
        ...frame,
        metadata: { ...(frame.metadata ?? defaultAnalogMetadata), ...patch },
      }));
    },
    setCrop(crop: CropSettings) {
      update(activeKey, (frame) => ({ ...frame, crop }));
    },
    selectPreset(presetId: string) {
      update(activeKey, (frame) => ({ ...frame, presetId }));
    },
  };
}
