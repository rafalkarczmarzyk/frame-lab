import {
  parsePhotoEditFile,
  photoEditByteLimit,
  photoEditExtension,
} from '../../../../core/src/photo-edits';
import { defaultRawDecoder } from '../../../../core/src/raw-preview-match';
import { defaultNegativeAdjustments } from '../../../../core/src/color-negative';
import { isRawSource } from './load-photo';
import type { FrameEdits } from './use-frame-edits';
import { platform } from '@/lib/platform';
import { cacheRecentPreview, forgetRecentPreview } from '@/lib/recent-files';

export interface DesktopPhotoEdits {
  register(
    file: File,
    remember?: boolean,
  ): Promise<{ token: string; identity: string }>;
  release(token: string): void;
  read(token: string): Promise<{ name: string; source: string } | undefined>;
  write(token: string, document: string): Promise<void>;
  locations(token: string): Promise<string[]>;
  remove(
    token: string,
    fingerprint: string,
    locations: string[],
  ): Promise<void>;
}

export interface PhotoEditStorage {
  identity(): Promise<string>;
  read(): Promise<FrameEdits | undefined>;
  write(edits: FrameEdits): Promise<void>;
  download(edits: FrameEdits): Promise<void>;
  parse(file: File): Promise<FrameEdits>;
  locations(): Promise<string[]>;
  remove(locations: string[]): Promise<void>;
  release(): void;
}

type StoredFile = { name: string; source: string };

async function browserEdits<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const opening = indexedDB.open('framelab-photo-edits', 1);
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    opening.onupgradeneeded = () => opening.result.createObjectStore('edits');
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('edits', mode);
      const request = operation(transaction.objectStore('edits'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () =>
        reject(
          transaction.error ?? Error('Photo edit storage was interrupted.'),
        );
    });
  } finally {
    db.close();
  }
}

export function photoFingerprint(source: File) {
  return source
    .arrayBuffer()
    .then(async (bytes) => {
      if (globalThis.crypto?.subtle) {
        return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      }
      // Web Crypto is unavailable over plain HTTP on a LAN. Keep the same
      // fingerprint so an edit file can still reopen on a secure origin.
      const { sha256 } = await import('@noble/hashes/sha256');
      return sha256(new Uint8Array(bytes));
    })
    .then((hash) =>
      Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join(''),
    );
}

export async function readBrowserRecentEdits(file: File) {
  const identity = await photoFingerprint(file);
  const stored = await browserEdits<StoredFile | undefined>(
    'readonly',
    (store) => store.get(identity),
  );
  if (!stored) return;
  const parsed = parsePhotoEditFile(stored.source);
  if (parsed.source.fingerprint === identity) return parsed.edits;
}

export function createPhotoEditStorage(
  original: File,
  source: File,
  remember = true,
): PhotoEditStorage {
  const service = platform().photoEdits;
  const filename = original.name + photoEditExtension;
  let registered: ReturnType<DesktopPhotoEdits['register']> | undefined;
  let hashed: Promise<string> | undefined;
  const registration = () =>
    (registered ??= service!.register(original, remember));
  const token = async () => (await registration()).token;
  const fingerprint = () => (hashed ??= photoFingerprint(source));
  async function identity() {
    if (service) {
      const nativeIdentity = await registration().then(
        (result) => result.identity,
        () => undefined,
      );
      if (nativeIdentity) return `path:${nativeIdentity}`;
    }
    return `content:${await fingerprint()}`;
  }
  async function serialize(edits: FrameEdits) {
    const { renderEditPreview } = await import('./project-previews');
    const previewJpeg = await renderEditPreview(source, edits).catch(
      () => undefined,
    );
    const document = {
      version: previewJpeg ? 2 : 1,
      source: { name: original.name, fingerprint: await fingerprint() },
      previewJpeg,
      previewFit: previewJpeg ? 'contain' : undefined,
      edits: isRawSource(source)
        ? {
            ...edits,
            adjustments: {
              ...defaultNegativeAdjustments,
              ...edits.adjustments,
              rawDecoder: edits.adjustments?.rawDecoder ?? defaultRawDecoder,
            },
          }
        : edits,
    };
    const json = JSON.stringify(document, null, 2) + '\n';
    return previewJpeg && new Blob([json]).size > photoEditByteLimit
      ? JSON.stringify(
          {
            ...document,
            version: 1,
            previewJpeg: undefined,
            previewFit: undefined,
          },
          null,
          2,
        ) + '\n'
      : json;
  }
  async function rememberEmbeddedPreview(src?: string) {
    const key = `scan:${await identity()}:saved`;
    if (src) cacheRecentPreview(key, [{ name: original.name, src }]);
    else forgetRecentPreview(key);
  }
  const validate = async (stored: StoredFile) => {
    try {
      const file = parsePhotoEditFile(stored.source);
      if (file.source.fingerprint !== (await fingerprint()))
        throw Error('The saved edits belong to a different photo.');
      await rememberEmbeddedPreview(
        file.previewFit === 'contain' ? file.previewJpeg : undefined,
      );
      return file.edits;
    } catch (error) {
      throw Error(
        `${stored.name}: ${error instanceof Error ? error.message : 'Could not read edits.'}`,
        { cause: error },
      );
    }
  };

  return {
    identity,
    async read() {
      let stored: StoredFile | undefined;
      if (service) {
        stored = await service.read(await token());
      } else {
        const key = await fingerprint();
        stored = await browserEdits<StoredFile | undefined>(
          'readonly',
          (store) => store.get(key),
        );
      }
      return stored ? validate(stored) : undefined;
    },
    async write(edits) {
      const source = await serialize(edits);
      const parsed = parsePhotoEditFile(source);
      if (service) await service.write(await token(), source);
      else {
        const key = await fingerprint();
        await browserEdits('readwrite', (store) =>
          store.put({ name: filename, source }, key),
        );
      }
      await rememberEmbeddedPreview(parsed.previewJpeg);
    },
    async download(edits) {
      const source = await serialize(edits);
      const parsed = parsePhotoEditFile(source);
      const result = await platform().saveFile(
        new Blob([source], { type: 'application/json' }),
        filename,
      );
      if (result !== 'cancelled')
        await rememberEmbeddedPreview(parsed.previewJpeg);
    },
    async parse(file) {
      if (file.size > photoEditByteLimit)
        throw Error(`${file.name}: Edit file is too large.`);
      return validate({ name: file.name, source: await file.text() });
    },
    async locations() {
      if (service) return service.locations(await token());
      const key = await fingerprint();
      return (await browserEdits('readonly', (store) => store.getKey(key)))
        ? ['Browser storage']
        : [];
    },
    async remove(locations) {
      const key = await fingerprint();
      if (service) await service.remove(await token(), key, locations);
      else if (locations.length)
        await browserEdits('readwrite', (store) => store.delete(key));
      await rememberEmbeddedPreview();
    },
    release() {
      if (service && registered)
        void registered.then(
          ({ token }) => service.release(token),
          () => {},
        );
    },
  };
}
