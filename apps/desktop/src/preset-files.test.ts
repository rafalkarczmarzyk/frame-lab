import {
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
  mkdir,
} from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PresetFiles } from './preset-files';
import { createPreset } from '../../../packages/core/src/presets';
import { createCaptionLayout } from '../../../packages/core/src/caption-layout';
const roots: string[] = [];
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'framelab-presets-'));
  roots.push(root);
  return { root, files: new PresetFiles(root) };
}
const preset = (id = 'test') =>
  createPreset(id, 'Name', createCaptionLayout(), []);
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((r) => rm(r, { recursive: true, force: true })),
  );
});
describe('macOS preset files', () => {
  it('creates a library and preserves the identical v1 JSON after restart and rename', async () => {
    const { root, files } = await setup();
    expect(await files.read()).toBe('[]');
    const value = preset();
    await files.write(JSON.stringify([value]));
    expect(
      JSON.parse(await readFile(join(root, 'presets/name.json'), 'utf8')),
    ).toEqual(value);
    expect(JSON.parse(await new PresetFiles(root).read())).toEqual([value]);
    await files.write(JSON.stringify([{ ...value, name: 'Renamed' }]));
    expect(await readdir(join(root, 'presets'))).toEqual(['renamed.json']);
    await files.write('[]');
    expect(await readdir(join(root, 'presets'))).toEqual([]);
  });
  it('rejects invalid IDs, duplicates and future versions before touching existing files', async () => {
    const { root, files } = await setup();
    await files.read();
    await files.write(JSON.stringify([preset()]));
    const before = await readFile(join(root, 'presets/name.json'), 'utf8');
    for (const input of [
      [preset('../escape')],
      [preset(), preset()],
      [{ ...preset(), version: 4 }],
    ])
      await expect(files.write(JSON.stringify(input))).rejects.toThrow();
    expect(await readFile(join(root, 'presets/name.json'), 'utf8')).toBe(
      before,
    );
  });
  it('reports unreadable input and leaves it untouched', async () => {
    const { root, files } = await setup();
    await files.read();
    const name = join(root, 'presets/broken.json');
    await writeFile(name, '{broken');
    await expect(new PresetFiles(root).read()).rejects.toThrow();
    expect(await readFile(name, 'utf8')).toBe('{broken');
  });
  it('does not overwrite an unrelated directory and allocates a collision suffix', async () => {
    const { root, files } = await setup();
    await files.read();
    await mkdir(join(root, 'presets/name.json'));
    await files.write(JSON.stringify([preset()]));
    expect(await readdir(join(root, 'presets'))).toEqual([
      'name-2.json',
      'name.json',
    ]);
    expect(
      JSON.parse(await readFile(join(root, 'presets/name-2.json'), 'utf8')),
    ).toEqual(preset());
  });
});

it('renames only the explicitly saved legacy preset, even when its JSON is unchanged', async () => {
  const { root, files } = await setup();
  await mkdir(join(root, 'presets'), { recursive: true });
  const one = preset('one');
  const two = preset('two');
  await writeFile(join(root, 'presets/one.json'), JSON.stringify(one));
  await writeFile(join(root, 'presets/two.json'), JSON.stringify(two));
  await files.read();
  await files.write(JSON.stringify([one, two]), ['one']);
  expect((await readdir(join(root, 'presets'))).sort()).toEqual([
    'name.json',
    'two.json',
  ]);
  await files.write(JSON.stringify([one, two]), ['one']);
  expect((await readdir(join(root, 'presets'))).sort()).toEqual([
    'name.json',
    'two.json',
  ]);
});
it('keeps duplicate names separate across restart, update, rename and deletion', async () => {
  const { root, files } = await setup();
  await files.read();
  const one = preset('one');
  const two = preset('two');
  await files.write(JSON.stringify([one, two]));
  expect((await readdir(join(root, 'presets'))).sort()).toEqual([
    'name-2.json',
    'name.json',
  ]);
  const restarted = new PresetFiles(root);
  await restarted.read();
  two.layout.containers[0]!.template = 'Changed';
  await restarted.write(JSON.stringify([one, two]));
  expect((await readdir(join(root, 'presets'))).sort()).toEqual([
    'name-2.json',
    'name.json',
  ]);
  await restarted.write(JSON.stringify([two]));
  expect(await readdir(join(root, 'presets'))).toEqual(['name-2.json']);
});
it('rejects external modifications instead of overwriting them', async () => {
  const { root, files } = await setup();
  await files.read();
  const value = preset();
  await files.write(JSON.stringify([value]));
  const external = { ...value, name: 'External change' };
  await writeFile(join(root, 'presets/name.json'), JSON.stringify(external));
  await expect(
    files.write(JSON.stringify([{ ...value, name: 'Overwrite' }])),
  ).rejects.toThrow('changed on disk');
  expect(
    JSON.parse(await readFile(join(root, 'presets/name.json'), 'utf8')),
  ).toEqual(external);
});

it('keeps desktop originals when the async editor cannot load a malformed file', async () => {
  const { root, files } = await setup();
  await files.read();
  await files.write(JSON.stringify([preset()]));
  const original = await readFile(join(root, 'presets/name.json'), 'utf8');
  const broken = join(root, 'presets/broken.json');
  await writeFile(broken, '{broken');
  const { AsyncPresetStore } =
    await import('../../../packages/editor/src/features/presets/async-preset-store');
  const { readPreset } = await import('../../../scripts/preset-node');
  const store = new AsyncPresetStore(
    new PresetFiles(root),
    (name, svg) =>
      readPreset(
        JSON.stringify({ ...preset(), icons: [{ name, svg, aspect: 1 }] }),
      ).icons[0]!,
  );
  await expect(store.ready).rejects.toThrow();
  await expect(store.commit(() => [])).rejects.toThrow();
  expect(await readFile(broken, 'utf8')).toBe('{broken');
  expect(await readFile(join(root, 'presets/name.json'), 'utf8')).toBe(
    original,
  );
});

it.each([1, 2, 3])(
  'reads historical label %i and saves v1 without migration artifacts',
  async (version) => {
    const { root, files } = await setup();
    const original = JSON.parse(
      readFileSync('tests/fixtures/presets/minimal.json', 'utf8'),
    );
    original.version = version;
    await mkdir(join(root, 'presets'), { recursive: true });
    const source = JSON.stringify(original);
    await writeFile(join(root, 'presets/old.json'), source);
    const values = JSON.parse(await files.read());
    expect(await readFile(join(root, 'presets/old.json'), 'utf8')).toBe(source);
    expect(values[0].version).toBe(1);
    values[0].name = 'Changed';
    await files.write(JSON.stringify(values), [values[0].id]);
    expect(await readdir(join(root, 'presets'))).toEqual(['changed.json']);
    expect(JSON.parse(await new PresetFiles(root).read())[0]).toEqual(
      values[0],
    );
  },
);
