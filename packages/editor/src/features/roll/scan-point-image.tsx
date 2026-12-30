import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { NeutralPoint } from '../../../../core/src/negative-adjustments';

export function ScanPointImage({
  src,
  label,
  onPoint,
  disabled,
  initialPoint,
}: {
  src: string;
  label: string;
  onPoint(point: NeutralPoint): void;
  disabled?: boolean;
  initialPoint?: NeutralPoint;
}) {
  const [cursor, setCursor] = useState(initialPoint ?? { x: 0.5, y: 0.5 });
  const [selected, setSelected] = useState(initialPoint);
  const [keyboard, setKeyboard] = useState(false);
  return (
    <Button
      variant="outline"
      size={null}
      aria-label={label}
      className="relative mx-auto block h-auto max-w-full cursor-crosshair overflow-hidden p-0"
      disabled={disabled}
      onClick={(event) => {
        if (!event.detail) {
          setSelected(cursor);
          setKeyboard(false);
          onPoint(cursor);
          return;
        }
        const rect = event.currentTarget
          .querySelector('img')
          ?.getBoundingClientRect();
        if (!rect || !rect.width || !rect.height) return;
        const point = {
          x: Math.max(
            0,
            Math.min(0.999999, (event.clientX - rect.left) / rect.width),
          ),
          y: Math.max(
            0,
            Math.min(0.999999, (event.clientY - rect.top) / rect.height),
          ),
        };
        setCursor(point);
        setSelected(point);
        setKeyboard(false);
        onPoint(point);
      }}
      onBlur={() => setKeyboard(false)}
      onKeyDown={(event) => {
        const direction = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
        }[event.key];
        if (!direction) return;
        event.preventDefault();
        setKeyboard(true);
        const step = event.shiftKey ? 0.001 : 0.01;
        setCursor((point) => ({
          x: Math.max(0, Math.min(0.999, point.x + step * direction[0]!)),
          y: Math.max(0, Math.min(0.999, point.y + step * direction[1]!)),
        }));
      }}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className="block h-auto max-h-[min(58svh,calc((94vw-2rem)*2/3),618px)] max-w-full"
      />
      {selected && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute z-10 size-2 -translate-1/2 rounded-full border border-white bg-sample-marker-base ring-1 ring-sample-marker-ring"
          style={{ left: `${selected.x * 100}%`, top: `${selected.y * 100}%` }}
        />
      )}
      {keyboard && (
        <span
          className="pointer-events-none absolute size-3 -translate-1/2 rounded-full border-2 border-input-focus-ring"
          style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` }}
        />
      )}
    </Button>
  );
}
