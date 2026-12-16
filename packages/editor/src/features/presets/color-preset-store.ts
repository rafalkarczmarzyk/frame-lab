import {
  parseColorPreset,
  type ColorPreset,
} from '../../../../core/src/color-presets';
import { platform } from '@/lib/platform';

const storageKey = 'framelab.color-presets';

export class ColorPresetStore {
  presets: ColorPreset[] = [];
  original: string | null = null;
  warning = '';
  issues: string[] = [];
  readonly ready: Promise<void>;
  private rejected: unknown[] = [];
  private blocked = false;
  private duplicateIds = new Set<string>();
  private queue: Promise<unknown>;
  private repository = platform().presets ?? {
    read: async () => platform().storage.getItem(storageKey) ?? '[]',
    write: async (source: string) => {
      platform().storage.setItem(storageKey, source);
    },
  };

  constructor() {
    this.ready = this.load();
    this.queue = this.ready;
  }

  private async load() {
    try {
      this.original = await this.repository.read();
      const values: unknown = JSON.parse(this.original);
      if (!Array.isArray(values)) throw Error('Invalid preset library.');
      const ids = new Set<string>();
      for (const [index, value] of values.entries()) {
        try {
          const preset = parseColorPreset(JSON.stringify(value));
          if (ids.has(preset.id)) {
            this.duplicateIds.add(preset.id);
            throw Error('Duplicate preset identifier.');
          }
          ids.add(preset.id);
          this.presets.push(preset);
        } catch (cause) {
          this.rejected.push(value);
          this.issues.push(`Entry ${index + 1}: ${String(cause)}`);
        }
      }
      if (this.rejected.length) {
        this.warning =
          'Some saved presets could not be read. Unreadable entries are preserved.';
      }
    } catch (cause) {
      this.blocked = true;
      this.warning =
        'Could not load saved presets. Saving is blocked to protect existing files.';
      this.issues.push(String(cause));
    }
  }

  commit(update: (current: ColorPreset[]) => ColorPreset[]) {
    const result = this.queue.then(async () => {
      if (this.blocked) throw Error(this.warning);
      const next = update(this.presets);
      const before = new Map(this.presets.map((preset) => [preset.id, preset]));
      const ids = new Set<string>();
      for (const preset of next) {
        parseColorPreset(JSON.stringify(preset));
        if (ids.has(preset.id)) throw Error('Duplicate preset identifier.');
        ids.add(preset.id);
      }
      const touched = next
        .filter((preset) => before.get(preset.id) !== preset)
        .map((preset) => preset.id);
      for (const id of this.duplicateIds) {
        if (!ids.has(id) || touched.includes(id))
          throw Error(
            'Resolve the duplicate preset files before changing this preset.',
          );
      }
      await this.repository.write(
        JSON.stringify([...next, ...this.rejected]),
        touched,
      );
      this.presets = next;
      return next;
    });
    this.queue = result.catch(() => {});
    return result;
  }
}
