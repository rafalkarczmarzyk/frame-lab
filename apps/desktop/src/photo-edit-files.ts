import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, open, realpath, rename, rm } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, normalize } from 'node:path';
import {
  parsePhotoEditFile,
  photoEditByteLimit,
  photoEditExtension,
} from '../../../packages/core/src/photo-edits';

type StorageLocation = 'adjacent' | 'global';

async function read(path: string) {
  try {
    const stat = await lstat(path);
    if (!stat.isFile() || stat.size > photoEditByteLimit)
      throw Error('Expected a regular edit file under 1 MiB.');
    const file = await open(path, 'r');
    try {
      const buffer = Buffer.alloc(photoEditByteLimit + 1);
      let size = 0;
      while (size < buffer.length) {
        const { bytesRead } = await file.read(
          buffer,
          size,
          buffer.length - size,
        );
        if (!bytesRead) break;
        size += bytesRead;
      }
      if (size > photoEditByteLimit) throw Error('Edit file is too large.');
      return buffer.toString('utf8', 0, size);
    } finally {
      await file.close();
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw Error(
      `${basename(path)}: ${error instanceof Error ? error.message : 'Could not read edit file.'}`,
      { cause: error },
    );
  }
}

export class PhotoEditFiles {
  private sources = new Map<string, { pathname: string; owner: number }>();

  private directory: string;

  constructor(directory: string) {
    this.directory = directory;
  }

  async register(owner: number, pathname: unknown) {
    if (
      typeof pathname !== 'string' ||
      !isAbsolute(pathname) ||
      !/\.(?:png|jpe?g|crw|cr2|cr3|nef|nrw|arw|srf|sr2|raf|rw2|raw|rwl|orf|ori|pef|ptx|srw|dng|3fr|fff|iiq|x3f|erf|kdc|dcr|mrw|mos|mef|mdc|r3d|bay|cap|eip|gpr|obm|rwz)$/iu.test(pathname)
    )
      throw Error('This photo has no supported filesystem location.');
    const canonicalPath = await realpath(pathname);
    const identity = createHash('sha256').update(canonicalPath).digest('hex');
    const token = randomUUID();
    this.sources.set(token, { owner, pathname: normalize(pathname) });
    return { token, identity };
  }

  release(owner: number, token: string) {
    if (this.sources.get(token)?.owner === owner) this.sources.delete(token);
  }

  private source(owner: number, token: string) {
    const source = this.sources.get(token);
    if (source?.owner !== owner)
      throw Error('The photo is no longer available.');
    return source.pathname;
  }

  private paths(pathname: string) {
    const key = createHash('sha256').update(pathname).digest('hex');
    return {
      adjacent: pathname + photoEditExtension,
      global: join(this.directory, key + photoEditExtension),
    };
  }

  private async verify(pathname: string, fingerprint: string) {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(pathname)) hash.update(chunk);
    if (hash.digest('hex') !== fingerprint)
      throw Error('The photo at the original location has changed.');
  }

  async read(owner: number, token: string, preferred: StorageLocation) {
    const paths = this.paths(this.source(owner, token));
    for (const path of [
      paths[preferred],
      paths[preferred === 'adjacent' ? 'global' : 'adjacent'],
    ]) {
      const source = await read(path);
      if (source !== undefined) return { name: basename(path), source };
    }
  }

  async write(
    owner: number,
    token: string,
    document: string,
    location: StorageLocation,
  ) {
    const pathname = this.source(owner, token);
    const parsed = parsePhotoEditFile(document);
    await this.verify(pathname, parsed.source.fingerprint);
    const path = this.paths(pathname)[location];
    const existing = await read(path);
    if (
      existing !== undefined &&
      parsePhotoEditFile(existing).source.fingerprint !==
        parsed.source.fingerprint
    )
      throw Error('The destination has edits belonging to a different photo.');
    if (location === 'global') await mkdir(dirname(path), { recursive: true });
    const directory = await realpath(dirname(path));
    const temporary = join(directory, `.${randomUUID()}.tmp`);
    const file = await open(temporary, 'wx', 0o600);
    try {
      const source = {
        name: basename(pathname),
        fingerprint: parsed.source.fingerprint,
      };
      await file.writeFile(
        JSON.stringify(
          {
            ...parsed,
            source: location === 'global' ? { ...source, pathname } : source,
          },
          null,
          2,
        ) + '\n',
      );
      await file.sync();
      await file.close();
      await rename(temporary, path);
    } finally {
      await file.close().catch(() => {});
      await rm(temporary, { force: true }).catch(() => {});
    }
  }

  async locations(owner: number, token: string) {
    const paths = this.paths(this.source(owner, token));
    const locations = [];
    for (const path of Object.values(paths)) {
      if ((await read(path)) !== undefined) locations.push(path);
    }
    return locations;
  }

  async remove(
    owner: number,
    token: string,
    fingerprint: string,
    confirmed: unknown,
  ) {
    const pathname = this.source(owner, token);
    if (
      !Array.isArray(confirmed) ||
      confirmed.some((path) => typeof path !== 'string')
    )
      throw Error('Invalid edit locations.');
    await this.verify(pathname, fingerprint);
    const files = [];
    for (const path of Object.values(this.paths(pathname))) {
      const existing = await read(path);
      if (existing === undefined) continue;
      if (!confirmed.includes(path))
        throw Error(
          'The saved edit locations have changed. Reopen the confirmation to continue.',
        );
      let savedFingerprint: string | undefined;
      try {
        savedFingerprint = parsePhotoEditFile(existing).source.fingerprint;
      } catch {
        // The confirmation explicitly included this unreadable edit file.
      }
      if (savedFingerprint && savedFingerprint !== fingerprint)
        throw Error(`${path}: The saved edits belong to a different photo.`);
      files.push(path);
    }
    const removed = [];
    for (const path of files) {
      try {
        await rm(path);
        removed.push(path);
      } catch {
        throw Error(
          `Could not remove ${path}.${removed.length ? ` Removed: ${removed.join(', ')}.` : ''}`,
        );
      }
    }
  }
}
