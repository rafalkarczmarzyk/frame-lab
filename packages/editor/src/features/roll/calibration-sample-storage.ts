import { platform } from '@/lib/platform';
import type { NeutralPoint } from '../../../../core/src/negative-adjustments';
import { rollProjectSchema } from '../../../../core/src/roll-project';
import type { FilmCalibration } from '../../../../core/src/roll-development';

export interface CalibrationSample {
  name: string;
  point: NeutralPoint;
  thumbnail: Blob;
}

interface StoredSample extends CalibrationSample {
  source: File | string;
}

let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('framelab-calibration-samples', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('samples');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

async function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const operation = db.transaction('samples', mode);
    const request = action(operation.objectStore('samples'));
    operation.oncomplete = () => resolve(request.result);
    operation.onabort = () => reject(operation.error);
  });
}

function sampleKey(rollId: string, calibration: FilmCalibration) {
  const normalized = rollProjectSchema.shape.calibration.parse(calibration);
  return JSON.stringify([rollId, normalized]);
}

async function filenameKey(key: string) {
  const bytes = new TextEncoder().encode(key);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

async function readRecord(rollId: string, calibration: FilmCalibration) {
  const key = sampleKey(rollId, calibration);
  const record: StoredSample | undefined = await transaction(
    'readonly',
    (store) => store.get(key),
  );
  return { key, record };
}

export async function readCalibrationSample(
  rollId: string,
  calibration: FilmCalibration,
): Promise<CalibrationSample | undefined> {
  const { record } = await readRecord(rollId, calibration);
  if (!record) return;
  return {
    name: record.name,
    point: record.point,
    thumbnail: record.thumbnail,
  };
}

export async function saveCalibrationSample(
  rollId: string,
  calibration: FilmCalibration,
  file: File,
  point: NeutralPoint,
  thumbnail: Blob,
  resampling?: FilmCalibration,
) {
  const { key, record: previous } = await readRecord(rollId, calibration);
  const original = resampling
    ? await readRecord(rollId, resampling)
    : undefined;
  const native = platform().calibrationFiles;
  let source = original?.record?.source ?? file;
  if (native && typeof source !== 'string') {
    const extension = /\.([a-z0-9]{1,8})$/iu
      .exec(file.name)?.[1]
      ?.toLowerCase();
    const rollLabel = rollId.replace(/[^a-z0-9-]/giu, '-').slice(0, 40);
    source = `calibration-${rollLabel}-${await filenameKey(key)}.${extension ?? 'raw'}`;
    await native.write(source, file);
  }
  try {
    await transaction('readwrite', (store) => {
      if (original && original.key !== key) store.delete(original.key);
      return store.put({ name: file.name, source, point, thumbnail }, key);
    });
  } catch (error) {
    if (
      native &&
      typeof source === 'string' &&
      source !== previous?.source &&
      source !== original?.record?.source
    )
      await native.remove(source);
    throw error;
  }
  if (
    native &&
    typeof previous?.source === 'string' &&
    previous.source !== source
  )
    await native.remove(previous.source);
}

export async function openCalibrationSample(
  rollId: string,
  calibration: FilmCalibration,
) {
  const { record } = await readRecord(rollId, calibration);
  if (!record) throw Error('The saved reference scan could not be found.');
  if (typeof record.source !== 'string') return record.source;
  const native = platform().calibrationFiles;
  if (!native) throw Error('The saved reference scan could not be found.');
  return new File([await native.read(record.source)], record.name);
}

export async function removeCalibrationSample(
  rollId: string,
  calibration: FilmCalibration,
) {
  const { key, record } = await readRecord(rollId, calibration);
  if (typeof record?.source === 'string')
    await platform().calibrationFiles?.remove(record.source);
  await transaction('readwrite', (store) => store.delete(key));
}
