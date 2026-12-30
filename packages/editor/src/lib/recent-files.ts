import type { FilmRollVariant } from '../../../core/src/roll-colors';
import type { FrameEdits } from '@/features/photo/use-frame-edits';

export interface RecentFile {
  id: string;
  kind: 'roll' | 'scan';
  name: string;
  location?: string;
  openedAt: number;
  rollOpenedAt?: number;
  previewKey?: string;
  rollColor?: FilmRollVariant;
  rollName?: string;
}

export interface RecentFilePreview {
  frameCount?: number;
  frames: RecentPreview[];
  edits?: FrameEdits;
  rollColor?: FilmRollVariant;
  rollName?: string;
}

export interface RecentFileService {
  list(): Promise<RecentFile[]>;
  preview(id: string): Promise<RecentFilePreview>;
  remove(id?: string): Promise<void>;
  read(entry: RecentFile, previewOnly?: boolean): Promise<File | undefined>;
  subscribe(refresh: () => void): () => void;
  onOpen(open: (id: string) => void): () => void;
}

const storageKey = 'framelab.recent-files.v1';
const handles = new WeakMap<File, FileSystemFileHandle>();
const sessionFiles = new Map<string, File>();
let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('framelab-recent-files', 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('handles'))
        db.createObjectStore('handles');
      if (!db.objectStoreNames.contains('previews'))
        db.createObjectStore('previews');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

async function handleRequest<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
  storeName = 'handles',
) {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const request = operation(transaction.objectStore(storeName));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

export function browserRecentFiles(): RecentFile[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(value)
      ? value
          .filter(
            (item): item is RecentFile =>
              item &&
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              (item.kind === 'roll' || item.kind === 'scan') &&
              typeof item.openedAt === 'number',
          )
          .slice(0, 20)
      : [];
  } catch {
    return [];
  }
}

export function updateBrowserRecentFiles(entries: RecentFile[]) {
  localStorage.setItem(storageKey, JSON.stringify(entries));
}

export function forgetBrowserRecentFile(id: string) {
  sessionFiles.delete(id);
  void handleRequest('readwrite', (store) => store.delete(id)).catch(() => {});
}

export function rememberBrowserFile(id: string, file: File) {
  sessionFiles.set(id, file);
  const handle = handles.get(file);
  if (handle)
    void handleRequest('readwrite', (store) => store.put(handle, id)).catch(
      () => {},
    );
}

type BrowserPicker = (options?: {
  multiple?: boolean;
  types?: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle[]>;

export function browserFilePicker() {
  return (window as Window & { showOpenFilePicker?: BrowserPicker })
    .showOpenFilePicker;
}

export async function pickBrowserFiles(
  kind: RecentFile['kind'],
  multiple = false,
) {
  const picker = browserFilePicker();
  if (!picker) return [];
  const selected = await picker.call(window, {
    multiple,
    ...(kind === 'roll'
      ? {
          types: [
            {
              description: 'FrameLab roll',
              accept: { 'application/json': ['.json', '.framelab-roll'] },
            },
          ],
        }
      : {}),
  });
  return Promise.all(
    selected.map(async (handle) => {
      const file = await handle.getFile();
      handles.set(file, handle);
      return file;
    }),
  );
}

export async function readBrowserRecentFile(
  entry: RecentFile,
  requestPermission = true,
) {
  const handle = await handleRequest<FileSystemFileHandle | undefined>(
    'readonly',
    (store) => store.get(entry.id),
  ).catch(() => undefined);
  if (handle) {
    const permissionHandle = handle as FileSystemFileHandle & {
      queryPermission?(): Promise<PermissionState>;
      requestPermission?(): Promise<PermissionState>;
    };
    if (
      requestPermission &&
      (await permissionHandle.queryPermission?.()) === 'prompt'
    )
      await permissionHandle.requestPermission?.();
    const file = await handle.getFile();
    handles.set(file, handle);
    return file;
  }
  return sessionFiles.get(entry.id);
}

export async function pruneBrowserRecentFiles() {
  const snapshot = browserRecentFiles();
  const missing = await Promise.all(
    snapshot.map(async (entry) => {
      try {
        const handle = await handleRequest<FileSystemFileHandle | undefined>(
          'readonly',
          (store) => store.get(entry.id),
        );
        if (!handle) return undefined;
        const permissionHandle = handle as FileSystemFileHandle & {
          queryPermission?(): Promise<PermissionState>;
        };
        if (
          permissionHandle.queryPermission &&
          (await permissionHandle.queryPermission()) !== 'granted'
        )
          return undefined;
        await handle.getFile();
      } catch (error) {
        if (error instanceof DOMException && error.name === 'NotFoundError')
          return entry;
      }
      return undefined;
    }),
  );
  const current = browserRecentFiles();
  const removed = current.filter((entry) =>
    missing.some(
      (item) => item?.id === entry.id && item.openedAt === entry.openedAt,
    ),
  );
  if (!removed.length) return current;
  const remaining = current.filter((entry) => !removed.includes(entry));
  updateBrowserRecentFiles(remaining);
  for (const entry of removed) {
    forgetBrowserRecentFile(entry.id);
    if (
      !entry.previewKey ||
      !remaining.some(({ previewKey }) => previewKey === entry.previewKey)
    )
      forgetRecentPreview(entry.previewKey ?? `history:${entry.id}`);
  }
  return remaining;
}

export interface RecentPreview {
  id?: string;
  name: string;
  src: string;
}

const previewMemory = new Map<string, RecentPreview[]>();
const previewLimit = 40;
const fittedPreviewKey = (key: string) => `contain:${key}`;

export function cacheRecentPreview(key: string, frames: RecentPreview[]) {
  const previous = previewMemory.get(key);
  if (!frames.some(({ src }) => src)) return;
  if (
    previous?.length === frames.length &&
    previous.every(
      (frame, i) =>
        frame.src === frames[i]?.src &&
        frame.name === frames[i]?.name &&
        frame.id === frames[i]?.id,
    )
  )
    return;
  previewMemory.delete(key);
  previewMemory.set(key, frames);
  while (previewMemory.size > previewLimit) {
    const oldest = previewMemory.keys().next().value;
    if (oldest === undefined) break;
    previewMemory.delete(oldest);
  }
  void handleRequest(
    'readwrite',
    (store) => {
      const request = store.put(
        { frames, updatedAt: Date.now() },
        fittedPreviewKey(key),
      );
      const entries: { key: IDBValidKey; updatedAt: number }[] = [];
      const cursor = store.openCursor();
      cursor.onsuccess = () => {
        const entry = cursor.result;
        if (entry) {
          entries.push({ key: entry.key, updatedAt: entry.value.updatedAt });
          entry.continue();
        } else {
          entries.sort((a, b) => b.updatedAt - a.updatedAt);
          for (const expired of entries.slice(previewLimit))
            store.delete(expired.key);
        }
      };
      return request;
    },
    'previews',
  ).catch(() => {});
}

export async function readRecentPreview(key: string) {
  return (
    previewMemory.get(key) ??
    (
      await handleRequest<{ frames: RecentPreview[] } | undefined>(
        'readonly',
        (store) => store.get(fittedPreviewKey(key)),
        'previews',
      ).catch(() => undefined)
    )?.frames ??
    []
  );
}

export function forgetRecentPreview(key: string) {
  previewMemory.delete(key);
  previewMemory.delete(`${key}:saved`);
  void handleRequest(
    'readwrite',
    (store) => {
      store.delete(fittedPreviewKey(`${key}:saved`));
      return store.delete(fittedPreviewKey(key));
    },
    'previews',
  ).catch(() => {});
}

export async function savedBrowserRollPreview(
  entry: RecentFile,
): Promise<RecentFilePreview> {
  if (entry.kind !== 'roll') return { frames: [] };
  const handle = await handleRequest<FileSystemFileHandle | undefined>(
    'readonly',
    (store) => store.get(entry.id),
  ).catch(() => undefined);
  const file = handle
    ? await handle.getFile().catch(() => undefined)
    : sessionFiles.get(entry.id);
  if (!file) return { frames: [] };
  const { parseRollProject, rollProjectByteLimit } =
    await import('../../../core/src/roll-project');
  if (file.size > rollProjectByteLimit) return { frames: [] };
  const project = parseRollProject(await file.text());
  const previews = new Map(
    project.previewFit === 'contain'
      ? project.previews?.map(({ frameId, jpeg }) => [frameId, jpeg])
      : undefined,
  );
  return {
    frameCount: project.frames.length,
    rollColor: project.rollColor,
    rollName: project.name,
    frames: project.frames.map(({ id, source }) => ({
      id,
      name: source.name,
      src: previews.get(id) ?? '',
    })),
  };
}
