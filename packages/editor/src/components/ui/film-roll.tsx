import { useBlobUrl } from '@/hooks/use-blob-url';
import {
  useEffect,
  useRef,
  type PointerEvent,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  FilmRollStart,
  type FilmRollVariant,
} from '@/components/brand/film-roll-start';
import { FilmRollFrame } from '@/components/brand/film-roll-frame';
import { FilmRollLeader } from '@/components/brand/film-roll-leader';
import { FilmRollEnd } from '@/components/brand/film-roll-end';
import { cn } from '@/lib/utils';
import { orientedImageStyle } from '@/lib/oriented-image-style';
import type { PhotoOrientation } from '../../../../core/src/photo-orientation';
import { Asterisk, CircleAlert, LoaderCircle, Save, X } from 'lucide-react';
import { IconButton } from './icon-button';
import { Tooltip } from './tooltip';
import './film-roll.css';

export interface FilmRollPhoto {
  id: string;
  src: string;
  blob?: Blob;
  name: string;
  orientation?: PhotoOrientation;
  saved?: boolean;
  dirty?: boolean;
  thumbnailStatus?: 'loading' | 'failed';
}

function FilmRollImage({
  photo,
  missingThumbnailLabel,
}: {
  photo: FilmRollPhoto;
  missingThumbnailLabel?: string;
}) {
  const blobUrl = useBlobUrl(photo.blob);
  const src = blobUrl || photo.src;
  return (
    <span className="film-roll-photo" data-status={photo.thumbnailStatus}>
      <img
        src={src || undefined}
        alt=""
        draggable={false}
        decoding="async"
        style={orientedImageStyle(photo.orientation)}
      />
      {!src && missingThumbnailLabel && photo.thumbnailStatus !== 'loading' && (
        <span className="film-roll-thumbnail-status">
          {missingThumbnailLabel}
        </span>
      )}
      {photo.thumbnailStatus && (
        <span className="film-roll-thumbnail-status">
          {photo.thumbnailStatus === 'loading' ? (
            <LoaderCircle
              className="animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : (
            <CircleAlert aria-hidden="true" />
          )}
        </span>
      )}
    </span>
  );
}

export interface FilmRollProps {
  photos: readonly FilmRollPhoto[];
  activePhotoId?: string;
  onSelectPhoto?: (id: string) => void;
  onClosePhoto?: (id: string) => void;
  closePhotoLabel?: string;
  onRollSettings?: () => void;
  onChooseColor?: () => void;
  previewOnly?: boolean;
  missingThumbnailLabel?: string;
  /** Reference height for film artwork; cassetteScale adjusts the shell independently. */
  height?: number;
  /** Scale the cassette independently while preserving film frame size. */
  cassetteScale?: number;
  className?: string;
  disabled?: boolean;
  variant?: FilmRollVariant;
  /** Optional actions below each frame; shown on hover or keyboard focus. */
  renderPhotoActions?: (photo: FilmRollPhoto) => ReactNode;
}

export function FilmRoll({
  photos,
  activePhotoId,
  onSelectPhoto,
  onClosePhoto,
  closePhotoLabel = 'Close photo',
  onRollSettings,
  onChooseColor,
  previewOnly = false,
  missingThumbnailLabel,
  height = 180,
  cassetteScale = 0.9,
  className,
  disabled = false,
  variant,
  renderPhotoActions,
}: FilmRollProps) {
  const frameWidth = Math.round((height * 148) / 180);
  const frameHeight = Math.round((height * 129) / 180);
  const cassetteHeight = Math.round(
    height * Math.max(0.8, Math.min(1, cassetteScale)),
  );
  const cassetteWidth = Math.round((cassetteHeight * 96) / 162);
  const tapeTop = Math.round(
    (cassetteHeight - frameHeight) / 2 + (height * 2) / 78,
  );
  const rollRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    id: number;
    x: number;
    scroll: number;
    max: number;
    moved: boolean;
  } | null>(null);

  const suppressClickRef = useRef(false);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    const roll = rollRef.current;
    const strip = stripRef.current;
    if (disabled || !event.isPrimary || event.button !== 0 || !roll || !strip)
      return;
    event.preventDefault();
    strip.setAttribute('data-pointer-input', 'true');
    suppressClickRef.current = false;
    dragRef.current = {
      id: event.pointerId,
      x: event.clientX,
      scroll: roll.scrollLeft,
      max: Math.max(0, strip.offsetWidth - roll.clientWidth),
      moved: false,
    };
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const roll = rollRef.current;
    const strip = stripRef.current;
    if (!drag || !roll || !strip || drag.id !== event.pointerId) return;
    const distance = event.clientX - drag.x;
    if (!drag.moved && Math.abs(distance) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      suppressClickRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      strip.setAttribute('data-dragging', 'true');
    }
    const desired = drag.scroll - distance;
    const clamped = Math.max(0, Math.min(drag.max, desired));
    // The leader repeats at a fixed pitch, so pulling never stretches the holes.
    const pull = Math.round(clamped - desired);
    strip.style.setProperty(
      '--film-leader-width',
      `${Math.max(0, pull) + 1}px`,
    );
    strip.style.setProperty('--film-pull', `${pull}px`);
    roll.scrollLeft = clamped;
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    // Touch starts with implicit capture on the pressed button. Transferring
    // capture to the strip must not cancel the drag when that button loses it.
    if (
      event.type === 'lostpointercapture' &&
      event.target !== event.currentTarget
    )
      return;
    if (dragRef.current?.id !== event.pointerId) return;
    dragRef.current = null;
    stripRef.current?.removeAttribute('data-dragging');
    stripRef.current?.style.setProperty('--film-pull', '0px');
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  }

  useEffect(() => {
    function showKeyboardFocus() {
      stripRef.current?.removeAttribute('data-pointer-input');
    }
    document.addEventListener('keydown', showKeyboardFocus, true);
    return () =>
      document.removeEventListener('keydown', showKeyboardFocus, true);
  }, []);

  useEffect(() => {
    dragRef.current = null;
    stripRef.current?.removeAttribute('data-dragging');
    stripRef.current?.style.setProperty('--film-pull', '0px');
  }, [disabled, photos.length]);

  useEffect(() => {
    const roll = rollRef.current;
    const strip = stripRef.current;
    if (!roll || !strip) return;
    function updateOverflow() {
      if (!roll || !strip) return;
      roll.dataset.morePhotos = String(
        strip.offsetWidth - roll.clientWidth - roll.scrollLeft > 1,
      );
      roll.parentElement?.setAttribute(
        'data-more-photos',
        roll.dataset.morePhotos,
      );
    }
    updateOverflow();
    const observer = new ResizeObserver(updateOverflow);
    observer.observe(roll);
    observer.observe(strip);
    roll.addEventListener('scroll', updateOverflow, { passive: true });
    return () => {
      observer.disconnect();
      roll.removeEventListener('scroll', updateOverflow);
    };
  }, []);

  useEffect(() => {
    const roll = rollRef.current;
    if (!roll || previewOnly) return;

    function scrollFilm(event: WheelEvent) {
      if (
        !roll ||
        event.ctrlKey ||
        event.shiftKey ||
        Math.abs(event.deltaX) >= Math.abs(event.deltaY)
      )
        return;

      const maxScroll = (stripRef.current?.offsetWidth ?? 0) - roll.clientWidth;
      if (maxScroll <= 0) return;
      const step =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? 16
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? roll.clientWidth
            : 1;
      const nextScroll = Math.min(
        maxScroll,
        Math.max(0, roll.scrollLeft + event.deltaY * step),
      );
      if (nextScroll === roll.scrollLeft) return;

      event.preventDefault();
      roll.scrollLeft = nextScroll;
    }

    // React wheel handlers are passive; a native listener lets the roll consume
    // vertical wheel movement without also scrolling the surrounding page.
    roll.addEventListener('wheel', scrollFilm, { passive: false });
    return () => roll.removeEventListener('wheel', scrollFilm);
  }, [previewOnly]);

  useEffect(() => {
    const roll = rollRef.current;
    const selected = roll?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!roll || !selected) return;
    const frame = selected.getBoundingClientRect();
    const viewport = roll.getBoundingClientRect();
    if (frame.left < viewport.left)
      roll.scrollLeft -= viewport.left - frame.left;
    else if (frame.right > viewport.right)
      roll.scrollLeft += frame.right - viewport.right;
  }, [activePhotoId]);

  return (
    <div
      className={cn(
        'film-roll',
        previewOnly && 'film-roll-preview',
        renderPhotoActions && 'film-roll-with-actions',
        className,
      )}
      style={
        {
          '--film-roll-height': `${height}px`,
          '--film-cassette-height': `${cassetteHeight}px`,
          '--film-cassette-width': `${cassetteWidth}px`,
          '--film-frame-width': `${frameWidth}px`,
          '--film-frame-height': `${frameHeight}px`,
          '--film-tail-width': `${Math.round((height * 150) / 180)}px`,
          '--film-tape-top': `${tapeTop}px`,
        } as CSSProperties
      }
    >
      <div className="film-roll-start">
        {onRollSettings || onChooseColor ? (
          <button
            type="button"
            className="film-roll-cassette-button"
            aria-label={onRollSettings ? 'Roll settings' : 'Choose roll color'}
            aria-haspopup={
              !onRollSettings && onChooseColor ? 'dialog' : undefined
            }
            disabled={disabled}
            onClick={onRollSettings ?? onChooseColor}
          >
            <FilmRollStart
              className="h-full w-full"
              variant={variant}
              exposures={photos.length}
            />
          </button>
        ) : (
          <FilmRollStart
            className="h-full w-full"
            variant={variant}
            exposures={photos.length}
          />
        )}
      </div>
      <div
        ref={rollRef}
        className="film-roll-viewport"
        role="region"
        aria-label="Photo film roll"
        tabIndex={-1}
      >
        <span className="sr-only" aria-live="polite">
          {photos.length} photos in roll
        </span>
        <div
          ref={stripRef}
          className="film-roll-strip"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onLostPointerCapture={finishDrag}
          onClickCapture={(event) => {
            if (suppressClickRef.current && event.detail !== 0) {
              event.preventDefault();
              event.stopPropagation();
              suppressClickRef.current = false;
            }
          }}
        >
          <FilmRollLeader
            scale={frameHeight / 129}
            className="film-roll-leader"
          />
          {photos.map((photo, index) => (
            <div className="film-roll-cell" key={photo.id}>
              <button
                type="button"
                disabled={disabled}
                tabIndex={previewOnly ? -1 : undefined}
                className="film-roll-frame"
                aria-label={`Photo ${index + 1}: ${photo.name}`}
                aria-pressed={photo.id === activePhotoId}
                aria-busy={photo.thumbnailStatus === 'loading' || undefined}
                aria-description={
                  [
                    photo.saved && 'Saved edits',
                    photo.dirty && 'Unsaved changes',
                    photo.thumbnailStatus === 'failed' &&
                      'Thumbnail unavailable',
                  ]
                    .filter(Boolean)
                    .join('. ') || undefined
                }
                onClick={() => onSelectPhoto?.(photo.id)}
              >
                <FilmRollImage
                  photo={photo}
                  missingThumbnailLabel={missingThumbnailLabel}
                />
                {(photo.saved || photo.dirty) && (
                  <Tooltip
                    content={
                      photo.saved && photo.dirty
                        ? 'This photo has saved edits and newer unsaved changes.'
                        : photo.saved
                          ? 'Saved edits'
                          : 'Unsaved changes'
                    }
                  >
                    <span
                      className="film-roll-edit-status film-roll-icon-background"
                      aria-hidden="true"
                    >
                      {photo.saved && <Save />}
                      {photo.dirty && <Asterisk />}
                    </span>
                  </Tooltip>
                )}
                <FilmRollFrame className="film-roll-overlay" />
              </button>
              {onClosePhoto && (
                <IconButton
                  className="film-roll-close"
                  label={`${closePhotoLabel}: ${photo.name}`}
                  tooltip={closePhotoLabel}
                  disabled={disabled}
                  onPointerDown={(event) => {
                    suppressClickRef.current = false;
                    event.stopPropagation();
                  }}
                  onClick={(event) => {
                    if (event.detail === 0) {
                      const cell = event.currentTarget.parentElement;
                      const adjacent =
                        cell?.nextElementSibling?.classList.contains(
                          'film-roll-cell',
                        )
                          ? cell.nextElementSibling
                          : cell?.previousElementSibling;
                      adjacent
                        ?.querySelector<HTMLElement>('.film-roll-frame')
                        ?.focus();
                    }
                    onClosePhoto(photo.id);
                  }}
                >
                  <span
                    className="film-roll-icon-background"
                    aria-hidden="true"
                  >
                    <X />
                  </span>
                </IconButton>
              )}
              {renderPhotoActions && (
                <div
                  className="film-roll-photo-actions"
                  onPointerDown={(event) => event.stopPropagation()}
                  role="group"
                  aria-label={`Settings for ${photo.name}`}
                >
                  {renderPhotoActions(photo)}
                </div>
              )}
            </div>
          ))}
          <button
            type="button"
            className="film-roll-handle"
            disabled={disabled}
            aria-label="Drag film to browse photos"
            title="Drag anywhere on the film · Arrow keys to browse"
            onKeyDown={(event) => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
                return;
              event.preventDefault();
              rollRef.current?.scrollBy({
                left: event.key === 'ArrowRight' ? frameWidth : -frameWidth,
              });
            }}
          >
            <FilmRollEnd className="film-roll-end" />
          </button>
        </div>
      </div>
    </div>
  );
}
