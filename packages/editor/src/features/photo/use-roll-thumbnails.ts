import { useEffect, useMemo, useState } from 'react';
import {
  defaultNegativeAdjustments,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import { originalOrientation } from '../../../../core/src/photo-orientation';
import { renderPhotoOverview } from './render-photo-overview';
import { useColorNegative } from './use-color-negative';
import { defaultCrop, type CropSettings } from './use-frame-edits';

type ThumbnailSource = HTMLImageElement | ImageBitmap;

export type RollThumbnail = { src: string; loading: boolean; failed: boolean };

type Revision = {
  file: File;
  rasterUrl?: string;
  adjustments?: NegativeAdjustments;
  crop: CropSettings;
};

type SavedThumbnail = { revision: Revision; src: string; failed: boolean };

function matches(saved: SavedThumbnail | undefined, revision: Revision) {
  return (
    saved?.revision.file === revision.file &&
    saved.revision.rasterUrl === revision.rasterUrl &&
    saved.revision.adjustments === revision.adjustments &&
    saved.revision.crop === revision.crop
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
  const rasterUrl = revision?.rasterUrl;
  const adjustments = revision?.adjustments;
  const crop = revision?.crop;

  useEffect(() => {
    if (!id || !file || !crop || (!source && !rasterUrl && !failed)) return;
    let cancelled = false;
    const run = async () => {
      let src = '';
      try {
        if (failed) throw Error('Thumbnail source unavailable');
        let image = source;
        if (!image && rasterUrl) {
          const raster = new Image();
          raster.src = rasterUrl;
          await raster.decode();
          image = raster;
        }
        if (!image || cancelled) return;
        src = renderPhotoOverview(
          image,
          image,
          crop,
          originalOrientation,
          'image/webp',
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
          revision: { file, rasterUrl, adjustments, crop },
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
  }, [id, file, rasterUrl, adjustments, crop, source, failed, save]);
}

export function useRollThumbnails({
  frames,
  activeId,
  invert,
  frameAdjustments,
  crops,
  activeSource,
  activeReady,
  activeFailed,
}: {
  frames: readonly { id: string; file: File; thumbnailUrl?: string }[];
  activeId: string;
  invert: boolean;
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
        frames.map(({ id, file, thumbnailUrl }) => [
          id,
          {
            file,
            rasterUrl: invert ? undefined : thumbnailUrl || undefined,
            adjustments: invert
              ? (frameAdjustments.get(id) ?? defaultNegativeAdjustments)
              : undefined,
            crop: crops.get(id) ?? defaultCrop,
          },
        ]),
      ),
    [frames, invert, frameAdjustments, crops],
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
  const needsActive = active && !matches(saved.get(activeId), active);
  useThumbnailJob(
    activeId,
    needsActive ? active : undefined,
    activeReady ? activeSource : undefined,
    invert && activeFailed,
    save,
  );

  const next = [...revisions].find(
    ([id, revision]) =>
      id !== activeId &&
      (revision.adjustments || revision.rasterUrl) &&
      !matches(saved.get(id), revision),
  );
  const [nextId, nextRevision] = next ?? [];
  const { result } = useColorNegative(
    invert ? nextRevision?.file : undefined,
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

  return new Map<string, RollThumbnail>(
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
  );
}
