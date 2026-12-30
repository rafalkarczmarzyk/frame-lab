import { Clock, FolderOpen, LoaderCircle, Plus, X } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { Button } from '@/components/ui/button';
import type { RollProjectFrame } from '../../../../core/src/roll-project';
import { useBlobUrl } from '@/hooks/use-blob-url';

const thumbnailSize = 'aspect-[3/2] w-full';

export function AddScansTile({
  disabled,
  onClick,
}: {
  disabled?: boolean;
  onClick(): void;
}) {
  return (
    <li className="relative min-w-0">
      <Button
        variant="outline"
        size={null}
        className="absolute inset-0 h-auto flex-col rounded-xl border-dashed"
        disabled={disabled}
        onClick={onClick}
      >
        <Plus aria-hidden="true" />
        Add scans
      </Button>
    </li>
  );
}

export function RollGalleryItem({
  frame,
  blob,
  cachedSrc,
  status,
  generation,
  notice,
  negative,
  onOpen,
  onLink,
  onRemove,
}: {
  frame: RollProjectFrame;
  blob?: Blob;
  cachedSrc?: string;
  status?: string;
  generation?: 'queued' | 'generating';
  notice?: string;
  negative?: boolean;
  onOpen?: () => void;
  onLink?: () => void;
  onRemove?: () => void;
}) {
  const src = useBlobUrl(blob) || cachedSrc;
  return (
    <li className="min-w-0 overflow-hidden rounded-xl border border-panel-border bg-sidebar-base">
      <div className={`relative overflow-hidden bg-app-base ${thumbnailSize}`}>
        {src ? (
          onOpen ? (
            <Button
              className="absolute inset-0 block size-full rounded-none p-0"
              variant="outline"
              size={null}
              aria-label={`Open ${frame.source.name}`}
              onClick={onOpen}
            >
              <img src={src} alt="" className="size-full object-contain" />
            </Button>
          ) : (
            <img
              src={src}
              alt={`${negative ? 'Negative' : 'Positive'} of ${frame.source.name}`}
              className="absolute inset-0 size-full object-contain"
              loading="lazy"
            />
          )
        ) : !generation ? (
          <div className="absolute inset-0 flex items-center justify-center p-3 text-center text-sm text-content-secondary">
            {status ?? 'Developing…'}
          </div>
        ) : null}
        {generation && (
          <div
            role="status"
            className={`pointer-events-none absolute inset-0 flex p-2 ${src ? 'items-end justify-end' : 'items-center justify-center'}`}
          >
            <span className="inline-flex items-center gap-2 rounded-md bg-sidebar-base px-2 py-1 text-xs text-content-secondary">
              {generation === 'generating' ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin motion-reduce:animate-none"
                />
              ) : (
                <Clock aria-hidden="true" className="size-4" />
              )}
              {generation === 'generating' ? 'Generating…' : 'Queued'}
            </span>
          </div>
        )}
      </div>
      <div className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <p
            title={frame.source.name}
            className="min-w-0 flex-1 wrap-anywhere text-sm font-medium"
          >
            {frame.source.name}
          </p>
          <div className="flex shrink-0 flex-wrap gap-1">
            {onLink && (
              <IconButton
                label={`Locate ${frame.source.name}`}
                tooltip="Locate scan…"
                className="min-w-8 px-1"
                onClick={onLink}
              >
                <FolderOpen aria-hidden="true" />
              </IconButton>
            )}
            {onRemove && (
              <IconButton
                label={`Remove ${frame.source.name} from project`}
                tooltip="Remove from roll"
                className="min-w-8 px-1"
                onClick={onRemove}
              >
                <X aria-hidden="true" />
              </IconButton>
            )}
          </div>
        </div>
        {notice && <p className="text-xs text-content-secondary">{notice}</p>}
        {onOpen && !src && (
          <Button variant="outline" size="sm" onClick={onOpen}>
            Frame details
          </Button>
        )}
      </div>
    </li>
  );
}
