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

export interface DesktopPhotoEdits {
  register(file: File): Promise<{ token: string; identity: string }>;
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

export function createPhotoEditStorage(
  original: File,
  source: File,
): PhotoEditStorage {
  const service = platform().photoEdits;
  const filename = original.name + photoEditExtension;
  let registered: ReturnType<DesktopPhotoEdits['register']> | undefined;
  let hashed: Promise<string> | undefined;
  const registration = () => (registered ??= service!.register(original));
  const token = async () => (await registration()).token;
  const fingerprint = () =>
    (hashed ??= source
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
      ));
  const serialize = async (edits: FrameEdits) =>
    JSON.stringify(
      {
        version: 1,
        source: { name: original.name, fingerprint: await fingerprint() },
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
      },
      null,
      2,
    ) + '\n';
  const validate = async (stored: StoredFile) => {
    try {
      const file = parsePhotoEditFile(stored.source);
      if (file.source.fingerprint !== (await fingerprint()))
        throw Error('The saved edits belong to a different photo.');
      return file.edits;
    } catch (error) {
      throw Error(
        `${stored.name}: ${error instanceof Error ? error.message : 'Could not read edits.'}`,
        { cause: error },
      );
    }
  };

  return {
    async identity() {
      if (service) {
        const identity = await registration().then(
          ({ identity }) => identity,
          () => undefined,
        );
        if (identity) return `path:${identity}`;
      }
      return `content:${await fingerprint()}`;
    },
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
      parsePhotoEditFile(source);
      if (service) await service.write(await token(), source);
      else {
        const key = await fingerprint();
        await browserEdits('readwrite', (store) =>
          store.put({ name: filename, source }, key),
        );
      }
    },
    async download(edits) {
      const source = await serialize(edits);
      parsePhotoEditFile(source);
      await platform().saveFile(
        new Blob([source], { type: 'application/json' }),
        filename,
      );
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
