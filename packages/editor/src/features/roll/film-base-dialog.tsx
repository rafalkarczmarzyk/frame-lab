import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import type {
  FilmCalibration,
  FilmProfile,
} from '../../../../core/src/roll-development';
import type { NeutralPoint } from '../../../../core/src/negative-adjustments';
import type { FilmBaseRequest } from './film-base.worker';
import { rollSourceInput } from './roll-source';
import { imageType } from '../photo/metadata';
import { readRawEmbeddedPreview } from '../photo/raw-embedded-preview';
import { ScanPointImage } from './scan-point-image';

export function FilmBaseDialog({
  file,
  profile,
  onApply,
  initialPoint,
  onClose,
}: {
  file: File;
  profile: FilmProfile;
  onApply(
    calibration: FilmCalibration,
    point: NeutralPoint,
    thumbnail: Blob,
  ): void | Promise<void>;
  initialPoint?: NeutralPoint;
  onClose(): void;
}) {
  const [src, setSrc] = useState('');
  const [previewSrc, setPreviewSrc] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [point, setPoint] = useState<NeutralPoint>();
  const thumbnail = useRef<Blob | undefined>(undefined);
  const [calibration, setCalibration] = useState<FilmCalibration>();
  const workerRef = useRef<Worker | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const worker = new Worker(
      new URL('./film-base.worker.ts', import.meta.url),
      { type: 'module' },
    );
    workerRef.current = worker;
    let url = '';
    let previewUrl = '';
    void file
      .slice(0, 16)
      .arrayBuffer()
      .then(async (header) =>
        imageType(new Uint8Array(header))
          ? file
          : (await readRawEmbeddedPreview(file))?.image,
      )
      .then((preview) => {
        if (!preview || url || controller.signal.aborted) return;
        previewUrl = URL.createObjectURL(preview);
        setPreviewSrc(previewUrl);
      })
      .catch(() => {
        // The full decode can still supply the image.
      });
    worker.onmessage = ({
      data,
    }: MessageEvent<{
      blob?: Blob;
      thumbnail?: Blob;
      calibration?: FilmCalibration;
      error?: string;
    }>) => {
      if (controller.signal.aborted) return;
      if (data.blob) {
        thumbnail.current = data.thumbnail;
        url = URL.createObjectURL(data.blob);
        setSrc(url);
      }
      setCalibration(data.calibration);
      setError(data.error ?? '');
      setBusy(false);
    };
    worker.onerror = () => {
      setError('Could not prepare the reference scan.');
      setBusy(false);
    };
    void rollSourceInput(file, true, controller.signal)
      .then((input) => {
        controller.signal.throwIfAborted();
        worker.postMessage(
          { ...input, type: 'load' } satisfies FilmBaseRequest,
          input.ppm ? [input.ppm] : [],
        );
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Could not read the reference scan.',
          );
      });
    return () => {
      controller.abort();
      workerRef.current = null;
      worker.terminate();
      if (url) URL.revokeObjectURL(url);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [file]);
  return (
    <Modal
      titleId="film-base-title"
      onClose={() => !saving && onClose()}
      className="w-[min(960px,94vw)]"
    >
      <div className="space-y-3 p-4">
        <h2 id="film-base-title" className="text-lg font-semibold">
          Sample film base
        </h2>
        <p className="text-sm text-content-secondary">
          Select a clean, unexposed patch away from the perforations and edge
          markings. Use the same light and camera setup for this roll.
        </p>
        <div className="flex h-[min(58svh,calc((94vw-2rem)*2/3),618px)] items-center justify-center overflow-hidden rounded-lg bg-app-base">
          {src ? (
            <ScanPointImage
              src={src}
              label="Select unexposed film patch"
              disabled={busy || saving}
              initialPoint={initialPoint}
              onPoint={(point) => {
                setPoint(point);
                setBusy(true);
                setCalibration(undefined);
                setError('');
                workerRef.current?.postMessage({
                  type: 'sample',
                  point,
                  profile,
                } satisfies FilmBaseRequest);
              }}
            />
          ) : previewSrc ? (
            <img
              src={previewSrc}
              alt=""
              draggable={false}
              className="size-full object-contain"
            />
          ) : null}
        </div>
        <div className="min-h-5 text-sm text-content-secondary">
          {error ? (
            <p role="alert">{error}</p>
          ) : !src ? (
            <p role="status">Decoding {file.name}…</p>
          ) : saving ? (
            <p role="status">Saving reference scan…</p>
          ) : busy ? (
            <p role="status">Sampling film base…</p>
          ) : null}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="default"
            disabled={!calibration || busy || saving}
            onClick={async () => {
              if (!calibration || !point || !thumbnail.current) return;
              setSaving(true);
              setError('');
              try {
                await onApply(calibration, point, thumbnail.current);
              } catch (cause) {
                setError(
                  cause instanceof Error
                    ? cause.message
                    : 'Could not save the reference scan.',
                );
              } finally {
                setSaving(false);
              }
            }}
          >
            Apply to roll
          </Button>
        </div>
      </div>
    </Modal>
  );
}
