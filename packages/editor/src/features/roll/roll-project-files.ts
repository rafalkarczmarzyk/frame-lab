import { createId } from '@/lib/create-id';
import { platform } from '@/lib/platform';
import { originalOrientation } from '../../../../core/src/photo-orientation';
import {
  rollProjectExtension,
  savedCalibrationSchema,
  type RollProject,
  type RollProjectFrame,
  type SavedCalibration,
} from '../../../../core/src/roll-project';

const calibrationKey = 'framelab.roll-calibrations.v1';

export function newRoll(name = 'Untitled roll'): RollProject {
  return {
    type: 'framelab-roll',
    version: 1,
    id: createId(),
    name,
    frames: [],
  };
}

export function sourceReference(file: File): RollProjectFrame['source'] {
  return {
    name: file.name,
    size: file.size,
    lastModified: file.lastModified,
    relativePath: file.webkitRelativePath || undefined,
  };
}

export function newRollFrame(file: File): RollProjectFrame {
  return {
    id: createId(),
    source: sourceReference(file),
    orientation: originalOrientation,
  };
}

export function matchSources(
  frames: readonly RollProjectFrame[],
  files: readonly File[],
) {
  const available = new Set(files);
  const links = new Map<string, File>();
  // Exact relative paths take priority when the selected folder is available.
  for (const exact of [true, false]) {
    for (const frame of frames) {
      if (links.has(frame.id)) continue;
      const matches = [...available].filter((file) => {
        if (file.name !== frame.source.name || file.size !== frame.source.size)
          return false;
        return exact
          ? !!file.webkitRelativePath &&
              file.webkitRelativePath === frame.source.relativePath
          : file.lastModified === frame.source.lastModified;
      });
      if (matches.length !== 1) continue;
      const [file] = matches as [File];
      if (
        !exact &&
        frames.filter(
          (other) =>
            !links.has(other.id) &&
            other.source.name === file.name &&
            other.source.size === file.size &&
            other.source.lastModified === file.lastModified,
        ).length > 1
      )
        continue;
      links.set(frame.id, file);
      available.delete(file);
    }
  }
  return links;
}

export function readCalibrations(): SavedCalibration[] {
  try {
    const data: unknown = JSON.parse(
      platform().storage.getItem(calibrationKey) ?? '[]',
    );
    if (!Array.isArray(data)) return [];
    return data.flatMap((item: unknown) => {
      const parsed = savedCalibrationSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    });
  } catch {
    return [];
  }
}

export function rollOutputName(name: string, extension = rollProjectExtension) {
  return `${
    name
      .trim()
      .replace(/[<>:"/\\|?*]/gu, '_')
      .slice(0, 100) || 'Untitled roll'
  }${extension}`;
}
