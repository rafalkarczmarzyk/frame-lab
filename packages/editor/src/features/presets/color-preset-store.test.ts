import { expect, it, vi } from 'vitest';
import { defaultColorPreset } from '../../../../core/src/color-presets';
import { ColorPresetStore } from './color-preset-store';

const repository = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }));
vi.mock('@/lib/platform', () => ({
  platform: () => ({ presets: repository }),
}));

it('keeps duplicates from becoming visible again after removal', async () => {
  const first = { ...defaultColorPreset, id: 'conflict' };
  const duplicate = { ...first, name: 'Conflicting copy' };
  repository.read.mockResolvedValue(JSON.stringify([first, duplicate]));
  const store = new ColorPresetStore();
  await store.ready;
  await expect(store.commit(() => [])).rejects.toThrow('duplicate preset');
  expect(repository.write).not.toHaveBeenCalled();
  expect(store.presets).toEqual([first]);
});
