import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import {
  access,
  copyFile,
  mkdir,
  mkdtemp,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const version = '0.22.3';
const archiveHash =
  '1edd33c66be1cfdc74e0a471c4143d25f0172234a46a44dce5511a396a35af55';
const cache = fileURLToPath(
  new URL('../release/native-tools/', import.meta.url),
);
const runFile = promisify(execFile);

export async function desktopLibRawDirectory() {
  const destination = join(cache, `libraw-${version}`);
  const binary = join(destination, 'dcraw_emu');
  if (
    await access(binary).then(
      () => true,
      () => false,
    )
  )
    return destination;

  await mkdir(cache, { recursive: true });
  const temporary = await mkdtemp(join(cache, '.libraw-'));
  try {
    const url = `https://www.libraw.org/data/LibRaw-${version}-macOS.zip`;
    console.log(`Preparing LibRaw ${version}…`);
    const response = await fetch(url, { signal: AbortSignal.timeout(90_000) });
    if (!response.ok)
      throw Error(`LibRaw download failed: HTTP ${response.status}`);
    const archive = Buffer.from(await response.arrayBuffer());
    if (createHash('sha256').update(archive).digest('hex') !== archiveHash)
      throw Error('LibRaw archive checksum mismatch.');
    const zip = join(temporary, 'libraw.zip');
    await writeFile(zip, archive);
    await runFile('/usr/bin/unzip', ['-q', zip, '-d', temporary]);
    const source = join(temporary, `LibRaw-${version}`);
    const staged = join(temporary, 'libraw');
    await mkdir(staged);
    await copyFile(join(source, 'bin/dcraw_emu'), join(staged, 'dcraw_emu'));
    for (const name of ['COPYRIGHT', 'LICENSE.CDDL', 'LICENSE.LGPL'])
      await copyFile(join(source, name), join(staged, name));
    await writeFile(
      join(staged, 'UPSTREAM.txt'),
      `LibRaw ${version}\n${url}\n`,
    );
    try {
      await rename(staged, destination);
    } catch (error) {
      if (!['EEXIST', 'ENOTEMPTY'].includes(error.code)) throw error;
      await access(binary);
    }
    return destination;
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
