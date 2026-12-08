import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { Group, Layer, Stage } from 'react-konva';
import type { NeutralPoint } from '../../../../core/src/color-negative';
import type { Size, View } from './navigator-geometry';

const diameter = 144;
const cursorGap = 18;
const magnification = 3;

function placeLoupe(pointer: NeutralPoint, viewport: Size) {
  const right = viewport.width - pointer.x - cursorGap;
  const left = pointer.x - cursorGap;
  const below = viewport.height - pointer.y - cursorGap;
  const above = pointer.y - cursorGap;
  const size = Math.floor(
    Math.min(
      diameter,
      viewport.width,
      viewport.height,
      Math.max(right, left, below, above),
    ),
  );
  if (size <= 0) return undefined;
  const clampedX = Math.max(0, Math.min(pointer.x, viewport.width - size));
  const clampedY = Math.max(0, Math.min(pointer.y, viewport.height - size));
  if (right >= size) return { x: pointer.x + cursorGap, y: clampedY, size };
  if (left >= size)
    return { x: pointer.x - cursorGap - size, y: clampedY, size };
  return {
    x: clampedX,
    y: below >= size ? pointer.y + cursorGap : pointer.y - cursorGap - size,
    size,
  };
}

export function PhotoSamplingLoupe({
  host,
  view,
  viewport,
  clip,
  samplePointAt,
  children,
}: {
  host: RefObject<HTMLDivElement | null>;
  view: View;
  viewport: Size;
  clip?: Size;
  samplePointAt: (local: NeutralPoint) => NeutralPoint | null | undefined;
  children: ReactNode;
}) {
  const [pointer, setPointer] = useState<NeutralPoint>();
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let frame = 0;
    let client: NeutralPoint | undefined;
    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      client = { x: event.clientX, y: event.clientY };
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!client) return;
        const bounds = element.getBoundingClientRect();
        setPointer({ x: client.x - bounds.left, y: client.y - bounds.top });
      });
    };
    const clear = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      client = undefined;
      setPointer(undefined);
    };
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerleave', clear);
    element.addEventListener('pointercancel', clear);
    window.addEventListener('blur', clear);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerleave', clear);
      element.removeEventListener('pointercancel', clear);
      window.removeEventListener('blur', clear);
    };
  }, [host]);

  if (!pointer || !samplePointAt(pointer)) return null;
  const position = placeLoupe(pointer, viewport);
  if (!position) return null;
  const { x, y, size } = position;
  const center = size / 2;
  const imageX = (pointer.x - view.x) / view.scale;
  const imageY = (pointer.y - view.y) / view.scale;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-10 overflow-hidden rounded-full bg-workspace-base shadow-panel ring-2 ring-border-subtle"
      style={{ left: x, top: y, width: size, height: size }}
    >
      <Stage width={size} height={size}>
        <Layer listening={false}>
          <Group
            x={center - imageX * magnification}
            y={center - imageY * magnification}
            scaleX={magnification}
            scaleY={magnification}
            clipWidth={clip?.width}
            clipHeight={clip?.height}
          >
            {children}
          </Group>
        </Layer>
      </Stage>
      <span className="absolute top-1/2 left-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white ring-1 ring-sample-marker-ring" />
    </div>
  );
}
