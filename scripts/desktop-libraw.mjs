import { Buffer } from 'node:buffer';
import console from 'node:console';
import process from 'node:process';
/* global fetch, AbortSignal */
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import {
  access,
  copyFile,
  link,
  mkdir,
  mkdtemp,
  rename,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { promisify } from 'node:util';

const version = '0.22.3';
const distributions = {
  darwin: [
    '-macOS.zip',
    '1edd33c66be1cfdc74e0a471c4143d25f0172234a46a44dce5511a396a35af55',
  ],
  win32: [
    '-Win64.zip',
    '4e2213a0b10e32199a30b9114a61376cdb40f94df861262b4a6dca659701276b',
  ],
  linux: [
    '.tar.gz',
    '789f3c33466210a1a0907f747a97c715d21bbf4af712f257fcbbd90111b227e4',
  ],
};

const archiveUrl = (suffix) =>
  `https://www.libraw.org/data/LibRaw-${version}${suffix}`;

export const libRawSource = {
  version,
  filename: `LibRaw-${version}${distributions.linux[0]}`,
  url: archiveUrl(distributions.linux[0]),
  sha256: distributions.linux[1],
};

export const libRawExecutableSuffix =
  process.platform === 'win32' ? '.exe' : '';
const cache = fileURLToPath(
  new URL('../release/native-tools/', import.meta.url),
);
const runFile = promisify(execFile);

export async function desktopLibRawDirectory() {
  const distribution = distributions[process.platform];
  if (!distribution) throw Error('LibRaw is unavailable on this platform.');
  const [suffix, archiveHash] = distribution;
  const destination = join(
    cache,
    `libraw-${version}-${process.platform}-${process.arch}`,
  );
  const binaries = ['dcraw_emu', 'raw-identify', 'simple_dcraw'].map(
    (name) => name + libRawExecutableSuffix,
  );
  const checkBinaries = () =>
    Promise.all(binaries.map((name) => access(join(destination, name))));
  if (
    await checkBinaries().then(
      () => true,
      () => false,
    )
  )
    return destination;

  await mkdir(cache, { recursive: true });
  const temporary = await mkdtemp(join(cache, '.libraw-'));
  try {
    const url = archiveUrl(suffix);
    console.log(`Preparing LibRaw ${version}…`);
    const response = await fetch(url, { signal: AbortSignal.timeout(90_000) });
    if (!response.ok)
      throw Error(`LibRaw download failed: HTTP ${response.status}`);
    const archive = Buffer.from(await response.arrayBuffer());
    if (createHash('sha256').update(archive).digest('hex') !== archiveHash)
      throw Error('LibRaw archive checksum mismatch.');
    const archivePath = join(temporary, `LibRaw-${version}${suffix}`);
    await writeFile(archivePath, archive);
    if (process.platform === 'win32') {
      await runFile('tar.exe', ['-xf', archivePath, '-C', temporary]);
    } else if (process.platform === 'linux') {
      await runFile('tar', ['-xzf', archivePath, '-C', temporary]);
    } else {
      await runFile('/usr/bin/unzip', ['-q', archivePath, '-d', temporary]);
    }
    const source = join(temporary, `LibRaw-${version}`);
    const staged = join(temporary, 'libraw');
    await mkdir(staged);
    if (process.platform === 'linux') {
      await runFile('./configure', ['--disable-shared', '--disable-openmp'], {
        cwd: source,
      });
      await runFile('make', ['-j2', ...binaries.map((name) => `bin/${name}`)], {
        cwd: source,
        maxBuffer: 8 * 1024 * 1024,
      });
    }
    const bin = join(source, 'bin');
    for (const name of await readdir(bin)) {
      if (binaries.includes(name) || /\.dll$/iu.test(name))
        await copyFile(join(bin, name), join(staged, name));
    }
    await Promise.all(binaries.map((name) => access(join(staged, name))));
    for (const name of ['COPYRIGHT', 'LICENSE.CDDL', 'LICENSE.LGPL'])
      await copyFile(join(source, name), join(staged, name));
    await writeFile(
      join(staged, 'UPSTREAM.txt'),
      `LibRaw ${version}\n${url}\n`,
    );
    try {
      await rename(staged, destination);
    } catch (error) {
      if (!['EEXIST', 'ENOTEMPTY', 'EPERM'].includes(error.code)) throw error;
      // Keep the same directory for already-running development launchers.
      // Publish missing tools atomically, without replacing binaries in use.
      for (const name of await readdir(staged)) {
        await link(join(staged, name), join(destination, name)).catch(
          (failure) => {
            if (failure.code !== 'EEXIST') throw failure;
          },
        );
      }
      await checkBinaries();
    }
    return destination;
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
