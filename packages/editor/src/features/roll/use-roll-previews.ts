import type { RollSource } from '@/lib/platform';
import { useEffect, useRef, useState } from 'react';
import { scanExposureCompensation } from '../../../../core/src/roll-development';
import type {
  RollProject,
  RollProjectFrame,
} from '../../../../core/src/roll-project';
import {
  inspectScan,
  readRollSource,
  renderRollPhoto,
  renderScanThumbnail,
} from './roll-source';

export interface RollThumbnailAsset {
  src?: string;
  blob?: Blob;
  stale?: boolean;
}

export function sameRollDevelopment(
  a: Pick<
    RollProject,
    'profile' | 'calibration' | 'exposureOffset' | 'brightness'
  >,
  b: Pick<
    RollProject,
    'profile' | 'calibration' | 'exposureOffset' | 'brightness'
  >,
) {
  return (
    (a.profile === b.profile ||
      JSON.stringify(a.profile) === JSON.stringify(b.profile)) &&
    (a.calibration === b.calibration ||
      JSON.stringify(a.calibration) === JSON.stringify(b.calibration)) &&
    (a.exposureOffset ?? 0) === (b.exposureOffset ?? 0) &&
    (a.brightness ?? 0) === (b.brightness ?? 0)
  );
}

type Preview = {
  source: RollSource;
  frame: RollProjectFrame;
  profile: RollProject['profile'];
  calibration: RollProject['calibration'];
  exposureOffset?: number;
  brightness?: number;
  blob?: Blob;
  negative?: boolean;
  error?: string;
  notice?: string;
};

function matches(
  preview: Preview | undefined,
  source: RollSource | undefined,
  frame: RollProjectFrame,
  project: Pick<
    RollProject,
    'profile' | 'calibration' | 'exposureOffset' | 'brightness'
  >,
) {
  return (
    !!preview &&
    preview.source === source &&
    preview.frame === frame &&
    sameRollDevelopment(preview, project)
  );
}

const emptyFrames: RollProjectFrame[] = [];
const emptyFiles = new Map<string, RollSource>();

export function useRollPreviews(
  project: RollProject | undefined,
  files: ReadonlyMap<string, RollSource> = emptyFiles,
  paused: boolean,
  delay = 0,
) {
  const {
    frames = emptyFrames,
    profile,
    calibration,
    exposureOffset,
    brightness,
  } = project ?? {};
  const cache = useRef(new Map<string, Preview>());
  const [results, setResults] = useState<ReadonlyMap<string, Preview>>(
    new Map(),
  );
  const [active, setActive] = useState<{
    preview: Preview;
    signal: AbortSignal;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const queue = async () => {
      if (signal.aborted) return;
      const current = new Map<string, Preview>();
      const publish = () => {
        if (signal.aborted) return;
        cache.current = current;
        setResults(new Map(current));
      };
      for (const frame of frames) {
        const previous = cache.current.get(frame.id);
        if (previous && previous.source === files.get(frame.id))
          current.set(frame.id, previous);
      }
      publish();
      if (paused) return;
      for (const frame of frames) {
        if (signal.aborted) return;
        const source = files.get(frame.id);
        if (
          !source ||
          matches(current.get(frame.id), source, frame, {
            profile,
            calibration,
            exposureOffset,
            brightness,
          })
        )
          continue;
        const preview: Preview = {
          source,
          frame,
          profile,
          calibration,
          exposureOffset,
          brightness,
        };
        setActive({ preview, signal });
        try {
          const file = await readRollSource(source);
          if (!profile || !calibration) {
            preview.blob = await renderScanThumbnail(file, frame, signal);
            preview.negative = true;
            current.set(frame.id, preview);
            publish();
            if (!signal.aborted) setActive(undefined);
            continue;
          }
          const scan = frame.scan ?? (await inspectScan(file));
          signal.throwIfAborted();
          const compensation = scanExposureCompensation(
            calibration.reference,
            scan,
          );
          if (compensation.status === 'incompatible')
            throw Error('Scan settings differ from the selected calibration.');
          if (compensation.status === 'missing-exif')
            preview.notice = 'EXIF incomplete · exposure unchanged';
          preview.blob = await renderRollPhoto(
            file,
            frame,
            { profile, calibration, exposureOffset, brightness },
            'jpg',
            signal,
            540,
          );
        } catch (cause) {
          if (signal.aborted) return;
          preview.error =
            cause instanceof Error
              ? cause.message
              : 'Could not develop this frame.';
          if (profile && calibration) {
            try {
              preview.blob = await renderScanThumbnail(
                await readRollSource(source),
                frame,
                signal,
              );
              preview.negative = true;
            } catch {
              if (signal.aborted) return;
            }
          }
        }
        current.set(frame.id, preview);
        publish();
        if (!signal.aborted) setActive(undefined);
      }
    };
    const timer = setTimeout(() => void queue(), delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    frames,
    profile,
    calibration,
    exposureOffset,
    brightness,
    files,
    paused,
    delay,
  ]);

  function getPreview(frame: RollProjectFrame, showPrevious = false) {
    const result = results.get(frame.id);
    const source = files.get(frame.id);
    return project &&
      ((showPrevious && result?.source === source) ||
        matches(result, source, frame, project))
      ? result
      : undefined;
  }

  function isGenerating(frame: RollProjectFrame) {
    return (
      !!project &&
      !paused &&
      !!active &&
      !active.signal.aborted &&
      matches(active.preview, files.get(frame.id), frame, project)
    );
  }

  return { getPreview, isGenerating };
}
