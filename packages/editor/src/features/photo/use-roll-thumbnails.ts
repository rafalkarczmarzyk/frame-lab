import { confirmedRollFrame } from '../roll/confirmed-roll';
import type { RollConversion } from '../../../../core/src/roll-development';
import { useEffect, useMemo, useState } from 'react';
import {
  defaultNegativeAdjustments,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import {
  originalOrientation,
  type PhotoOrientation,
} from '../../../../core/src/photo-orientation';
import type { ImageDimensions } from '../../../../core/src/document';
import { renderPhotoOverview } from './render-photo-overview';
import { useColorNegative } from './use-color-negative';
import { defaultCrop, type CropSettings } from './use-frame-edits';

type ThumbnailSource = HTMLImageElement | ImageBitmap;

export type RollThumbnail = { src: string; loading: boolean; failed: boolean };

type Revision = {
  file: File;
  conversion?: RollConversion;
  adjustments?: NegativeAdjustments;
  crop: CropSettings;
  orientation: PhotoOrientation;
  sourceWidth?: number;
  sourceHeight?: number;
  matte?: string;
};

type SavedThumbnail = { revision: Revision; src: string; failed: boolean };

function matches(saved: SavedThumbnail | undefined, revision: Revision) {
  return (
    saved?.revision.file === revision.file &&
    saved.revision.conversion === revision.conversion &&
    saved.revision.adjustments === revision.adjustments &&
    saved.revision.crop === revision.crop &&
    saved.revision.orientation === revision.orientation &&
    saved.revision.sourceWidth === revision.sourceWidth &&
    saved.revision.sourceHeight === revision.sourceHeight &&
    saved.revision.matte === revision.matte
  );
}

function useThumbnailJob(
  id: string | undefined,
  revision: Revision | undefined,
  source: ThumbnailSource | undefined,
  failed: boolean,
  save: React.Dispatch<React.SetStateAction<Map<string, SavedThumbnail>>>,
) {
  const file = revision?.file;
  const conversion = revision?.conversion;
  const adjustments = revision?.adjustments;
  const crop = revision?.crop;
  const orientation = revision?.orientation;
  const sourceWidth = revision?.sourceWidth;
  const sourceHeight = revision?.sourceHeight;
  const matte = revision?.matte;

  useEffect(() => {
    if (!id || !file || !crop || !orientation || (!source && !failed)) return;
    let cancelled = false;
    const run = async () => {
      let src = '';
      try {
        if (failed) throw Error('Thumbnail source unavailable');
        if (!source || cancelled) return;
        src = renderPhotoOverview(
          source,
          sourceWidth && sourceHeight
            ? { width: sourceWidth, height: sourceHeight }
            : source,
          crop,
          orientation,
          'image/webp',
          matte,
        );
        if (src) {
          const thumbnail = new Image();
          thumbnail.src = src;
          await thumbnail.decode();
        }
      } catch {
        src = '';
      }
      if (cancelled) return;
      save((previous) =>
        new Map(previous).set(id, {
          revision: {
            file,
            conversion,
            adjustments,
            crop,
            orientation,
            sourceWidth,
            sourceHeight,
            matte,
          },
          src: src || previous.get(id)?.src || '',
          failed: !src,
        }),
      );
    };
    const frame = requestAnimationFrame(() => void run());
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [
    id,
    file,
    conversion,
    adjustments,
    crop,
    orientation,
    sourceWidth,
    sourceHeight,
    matte,
    source,
    failed,
    save,
  ]);
}

export function useRollThumbnails({
  frames,
  activeId,
  alphaMatte,
  frameAdjustments,
  crops,
  activeSource,
  activeReady,
  activeFailed,
}: {
  frames: readonly {
    id: string;
    file: File;
    orientation?: PhotoOrientation;
    mayHaveTransparency?: boolean;
    photo?: { dimensions: ImageDimensions };
    rawDimensions?: ImageDimensions;
  }[];
  activeId: string;
  alphaMatte: string;
  frameAdjustments: ReadonlyMap<string, NegativeAdjustments>;
  crops: ReadonlyMap<string, CropSettings>;
  activeSource?: ThumbnailSource;
  activeReady: boolean;
  activeFailed: boolean;
}) {
  const [saved, save] = useState(() => new Map<string, SavedThumbnail>());
  const revisions = useMemo(
    () =>
      new Map(
        frames.map((frame) => {
          const { id, file, orientation } = frame;
          const dimensions = frame.rawDimensions ?? frame.photo?.dimensions;
          return [
            id,
            {
              file,
              conversion: confirmedRollFrame(file)?.conversion,
              adjustments:
                frameAdjustments.get(id) ?? defaultNegativeAdjustments,
              crop: crops.get(id) ?? defaultCrop,
              orientation: orientation ?? originalOrientation,
              sourceWidth: dimensions?.width,
              sourceHeight: dimensions?.height,
              matte: frame.mayHaveTransparency ? alphaMatte : undefined,
            },
          ];
        }),
      ),
    [frames, frameAdjustments, crops, alphaMatte],
  );

  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      save((previous) => {
        if ([...previous.keys()].every((id) => revisions.has(id)))
          return previous;
        return new Map([...previous].filter(([id]) => revisions.has(id)));
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [revisions]);

  const active = revisions.get(activeId);
  const savedActive = saved.get(activeId);
  const needsActive =
    active &&
    (!matches(savedActive, active) || (savedActive?.failed && activeReady));
  useThumbnailJob(
    activeId,
    needsActive ? active : undefined,
    activeReady ? activeSource : undefined,
    activeFailed,
    save,
  );

  const next = [...revisions].find(
    ([id, revision]) => id !== activeId && !matches(saved.get(id), revision),
  );
  const [nextId, nextRevision] = next ?? [];
  const { result } = useColorNegative(
    nextRevision?.adjustments ? nextRevision.file : undefined,
    nextRevision?.adjustments ?? defaultNegativeAdjustments,
  );
  const backgroundSource =
    result &&
    'image' in result &&
    !result.draft &&
    result.adjustments === nextRevision?.adjustments
      ? result.image
      : undefined;
  useThumbnailJob(
    nextId,
    nextRevision,
    backgroundSource,
    !!result && 'error' in result,
    save,
  );

  return useMemo(
    () =>
      new Map<string, RollThumbnail>(
        [...revisions].map(([id, revision]) => {
          const current = saved.get(id);
          const ready = matches(current, revision);
          return [
            id,
            {
              src: current?.src ?? '',
              loading: !ready,
              failed: ready && !!current?.failed,
            },
          ];
        }),
      ),
    [revisions, saved],
  );
}
