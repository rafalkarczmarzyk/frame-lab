import { jpegPreviewSchema } from '../../../../core/src/jpeg-preview';
import { enabledAdjustments } from '../../../../core/src/photo-modules';
import { originalOrientation } from '../../../../core/src/photo-orientation';
import {
  rollProjectByteLimit,
  type RollProject,
} from '../../../../core/src/roll-project';
import type { RollSource } from '@/lib/platform';
import {
  readRollSource,
  renderRollPhoto,
  renderScanThumbnail,
  combinedBrightness,
  inspectScan,
} from '../roll/roll-source';
import { newRollFrame } from '../roll/roll-project-files';
import { renderPhotoExport } from './export-photo';
import type { FrameEdits } from './use-frame-edits';

const previewWidth = 324;
const previewHeight = 216;

async function jpegDataUrl(blob: Blob | string) {
  const source =
    typeof blob === 'string' ? new Image() : await createImageBitmap(blob);
  try {
    if (source instanceof HTMLImageElement && typeof blob === 'string') {
      source.src = blob;
      await source.decode();
    }
    const canvas = document.createElement('canvas');
    canvas.width = previewWidth;
    canvas.height = previewHeight;
    const context = canvas.getContext('2d');
    if (!context) throw Error('Could not render the JPEG preview.');
    context.fillStyle = 'black';
    context.fillRect(0, 0, previewWidth, previewHeight);
    const scale = Math.min(
      previewWidth / source.width,
      previewHeight / source.height,
    );
    const width = source.width * scale;
    const height = source.height * scale;
    context.drawImage(
      source,
      (previewWidth - width) / 2,
      (previewHeight - height) / 2,
      width,
      height,
    );
    return jpegPreviewSchema.parse(canvas.toDataURL('image/jpeg', 0.85));
  } finally {
    if (!(source instanceof HTMLImageElement)) source.close();
  }
}

/** Remove matching black margins baked into saved 3:2 previews. */
export async function coverRollPreview(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  if (
    image.naturalWidth !== previewWidth ||
    image.naturalHeight !== previewHeight
  )
    return src;

  const canvas = document.createElement('canvas');
  canvas.width = previewWidth;
  canvas.height = previewHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return src;
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, previewWidth, previewHeight);
  const blackLine = (index: number, vertical: boolean) => {
    const length = vertical ? previewHeight : previewWidth;
    for (let position = 0; position < length; position++) {
      const x = vertical ? index : position;
      const y = vertical ? position : index;
      const offset = (y * previewWidth + x) * 4;
      if (
        Math.max(
          data[offset] ?? 255,
          data[offset + 1] ?? 255,
          data[offset + 2] ?? 255,
        ) > 12
      )
        return false;
    }
    return true;
  };

  const matchingInset = (size: number, vertical: boolean) => {
    let start = 0;
    let end = 0;
    while (start < size / 2 && blackLine(start, vertical)) start++;
    while (end < size / 2 && blackLine(size - 1 - end, vertical)) end++;
    const inset = Math.min(start, end);
    return inset >= 4 && Math.abs(start - end) <= 4 ? inset : 0;
  };
  const horizontalInset = matchingInset(previewWidth, true);
  const verticalInset = matchingInset(previewHeight, false);
  if (!horizontalInset && !verticalInset) return src;
  const scale = Math.min(
    (previewWidth - 2 * horizontalInset) / previewWidth,
    (previewHeight - 2 * verticalInset) / previewHeight,
  );
  if (scale <= 0) return src;
  const width = previewWidth * scale;
  const height = previewHeight * scale;
  context.drawImage(
    image,
    (previewWidth - width) / 2,
    (previewHeight - height) / 2,
    width,
    height,
    0,
    0,
    previewWidth,
    previewHeight,
  );
  return canvas.toDataURL('image/jpeg', 0.9);
}

export async function renderRecentScanPreview(
  file: File,
  signal: AbortSignal,
  edits?: FrameEdits,
) {
  if (edits) {
    await inspectScan(file);
    return renderEditPreview(file, edits, signal);
  }
  return jpegDataUrl(
    await renderScanThumbnail(file, newRollFrame(file), signal),
  );
}

export async function renderEditPreview(
  file: File,
  edits: FrameEdits,
  signal = new AbortController().signal,
) {
  const disabled = edits.disabledModules;
  return jpegDataUrl(
    await renderPhotoExport({
      file,
      format: 'jpg',
      quality: 0.85,
      compression: 'none',
      preview: previewWidth,
      adjustments: enabledAdjustments(edits.adjustments, disabled),
      orientation: disabled?.includes('orientation')
        ? originalOrientation
        : (edits.orientation ?? originalOrientation),
      crop: disabled?.includes('crop') ? undefined : edits.crop,
      signal,
    }),
  );
}

export async function renderProjectPreviews(
  project: RollProject,
  sources: ReadonlyMap<string, RollSource>,
  {
    signal = new AbortController().signal,
    byteBudget = Infinity,
    maxPreviews = Infinity,
    onPreview,
  }: {
    signal?: AbortSignal;
    byteBudget?: number;
    maxPreviews?: number;
    onPreview?(preview: NonNullable<RollProject['previews']>[number]): void;
  } = {},
): Promise<RollProject['previews']> {
  if (!project.profile || !project.calibration) return;
  const previews: NonNullable<RollProject['previews']> = [];
  const conversion = { ...project, brightness: combinedBrightness(project) };
  for (const frame of project.frames) {
    if (byteBudget < 256 || previews.length >= maxPreviews) break;
    signal.throwIfAborted();
    const source = sources.get(frame.id);
    if (!source) continue;
    try {
      const file = await readRollSource(source);
      const jpeg = await jpegDataUrl(
        await renderRollPhoto(
          file,
          frame,
          conversion,
          'jpg',
          signal,
          previewWidth,
        ),
      );
      const preview = { frameId: frame.id, jpeg };
      const bytes = JSON.stringify(preview).length + 64;
      if (bytes > byteBudget) continue;
      byteBudget -= bytes;
      previews.push(preview);
      onPreview?.(preview);
    } catch {
      signal.throwIfAborted();
    }
  }
  return previews.length ? previews : undefined;
}

export async function embedProjectPreviews(
  project: RollProject,
  ready: ReadonlyMap<string, Blob | string>,
  previous: RollProject | undefined,
  signal?: AbortSignal,
): Promise<RollProject> {
  const base = {
    ...project,
    version: project.rollColor ? (2 as const) : (1 as const),
    previews: undefined,
    previewFit: undefined,
  };
  const sharedSettings = (entry: RollProject) =>
    JSON.stringify([
      entry.profile,
      entry.calibration,
      entry.exposureOffset,
      combinedBrightness(entry),
    ]);
  const imageSettings = ({
    source,
    scan,
    orientation,
    crop,
    adjustments,
    disabledModules,
  }: RollProject['frames'][number]) =>
    JSON.stringify([
      source.name,
      source.size,
      source.lastModified,
      scan,
      orientation,
      crop,
      adjustments,
      disabledModules,
    ]);
  const sameRoll =
    previous?.previewFit === 'contain' &&
    sharedSettings(project) === sharedSettings(previous);
  const oldFrames = new Map(
    sameRoll ? previous.frames.map((frame) => [frame.id, frame]) : [],
  );
  const oldPreviews = new Map(
    sameRoll
      ? previous.previews?.map(({ frameId, jpeg }) => [frameId, jpeg])
      : [],
  );
  let byteBudget =
    rollProjectByteLimit -
    new Blob([JSON.stringify(base, null, 2)]).size -
    4096;
  const previews: NonNullable<RollProject['previews']> = [];
  for (const frame of project.frames) {
    signal?.throwIfAborted();
    if (byteBudget < 256) break;
    const oldFrame = oldFrames.get(frame.id);
    const retained =
      oldFrame && imageSettings(oldFrame) === imageSettings(frame)
        ? oldPreviews.get(frame.id)
        : undefined;
    const source = ready.get(frame.id);
    const jpeg =
      retained ??
      (source && (await jpegDataUrl(source).catch(() => undefined)));
    if (!jpeg) continue;
    const bytes = JSON.stringify({ frameId: frame.id, jpeg }).length + 64;
    if (bytes > byteBudget) continue;
    byteBudget -= bytes;
    previews.push({ frameId: frame.id, jpeg });
  }
  signal?.throwIfAborted();
  return previews.length
    ? { ...base, version: 2, previews, previewFit: 'contain' }
    : base;
}

export function projectRecentPreviews(project: RollProject) {
  const saved = new Map(
    project.previewFit === 'contain'
      ? project.previews?.map(({ frameId, jpeg }) => [frameId, jpeg])
      : undefined,
  );
  return project.frames.map(({ id, source }) => ({
    id,
    name: source.name,
    src: saved.get(id) ?? '',
  }));
}
