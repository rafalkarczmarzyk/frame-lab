import {
  clamp,
  handles,
  resizeCrop,
  type Handle,
} from './crop-overlay-geometry';
import { useId, useRef, type PointerEvent } from 'react';
import {
  cropOverscan,
  type CropRect,
  type FrameCrop,
} from '../../../../core/src/frame-crop';

const rotateCursor =
  'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2724%27 height=%2724%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27M19 11a7 7 0 1 0-2 6m2-11v5h-5%27 fill=%27none%27 stroke=%27black%27 stroke-width=%274%27/%3E%3Cpath d=%27M19 11a7 7 0 1 0-2 6m2-11v5h-5%27 fill=%27none%27 stroke=%27white%27 stroke-width=%272%27/%3E%3C/svg%3E") 12 12, grab';

export function CropOverlay({
  rect,
  referenceArea,
  label = 'Crop selection',
  overscan = cropOverscan,
  showThirds = false,
  fixedFrame = false,
  maskBounds,
  ratio,
  angle,
  onRotate,
  onChange,
  width,
  height,
  x,
  y,
}: {
  rect: CropRect;
  referenceArea?: FrameCrop;
  label?: string;
  overscan?: number;
  showThirds?: boolean;
  fixedFrame?: boolean;
  maskBounds?: CropRect;
  ratio?: number;
  angle: number;
  onRotate: (angle: number) => void;
  onChange: (rect: CropRect) => void;
  width: number;
  height: number;
  x: number;
  y: number;
}) {
  type Point = { x: number; y: number };
  const drag = useRef<{
    id: number;
    mode: Handle | 'move' | 'draw' | 'rotate';
    angle: number;
    rotation?: { previous: Point; angle: number };
    point: Point;
    rect: CropRect;
  } | null>(null);
  const maskId = useId();
  const minEdge = -overscan;
  const maxEdge = 1 + overscan;
  const cropX = rect.x * width;
  const cropY = rect.y * height;
  const cropWidth = rect.width * width;
  const cropHeight = rect.height * height;
  const centerX = cropX + cropWidth / 2;
  const centerY = cropY + cropHeight / 2;
  const frameTransform = fixedFrame
    ? undefined
    : `rotate(${angle} ${centerX} ${centerY})`;
  const shadeBounds = maskBounds ?? { x: 0, y: 0, width, height };
  const pointer = (event: PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };
  const local = (point: Point, rotation: number) => {
    const radians = (-rotation * Math.PI) / 180;
    const dx = point.x - centerX;
    const dy = point.y - centerY;
    return {
      x: (centerX + dx * Math.cos(radians) - dy * Math.sin(radians)) / width,
      y: (centerY + dx * Math.sin(radians) + dy * Math.cos(radians)) / height,
    };
  };
  const direction = (point: Point) =>
    Math.atan2(point.y - centerY, point.x - centerX);
  return (
    <svg
      aria-label={label}
      className="pointer-events-none absolute z-10 overflow-visible touch-none"
      style={{ left: x, top: y, width, height }}
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        const target = (event.target as SVGElement).dataset.crop as
          Handle | 'move' | undefined;
        const mode = target ?? (event.altKey ? 'draw' : 'rotate');
        const point = pointer(event);
        drag.current = {
          id: event.pointerId,
          mode,
          point,
          angle,
          rect,
          rotation: mode === 'rotate' ? { previous: point, angle } : undefined,
        };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || start.id !== event.pointerId) return;
        const { rect: r, mode } = start;
        const current = pointer(event);
        if (start.rotation) {
          const rotation = start.rotation;
          const delta =
            ((direction(current) - direction(rotation.previous)) * 180) /
            Math.PI;
          const step =
            (((delta + 540) % 360) - 180) * (event.shiftKey ? 0.1 : 1);
          rotation.previous = current;
          rotation.angle = clamp(
            rotation.angle + (fixedFrame ? -step : step),
            -45,
            45,
          );
          onRotate(rotation.angle);
          return;
        }
        const point = local(current, 0);
        const initial = local(start.point, 0);
        const origin = {
          x: clamp(initial.x, minEdge, maxEdge),
          y: clamp(initial.y, minEdge, maxEdge),
        };
        if (mode === 'move') {
          onChange({
            ...r,
            x: clamp(r.x + point.x - initial.x, minEdge, maxEdge - r.width),
            y: clamp(r.y + point.y - initial.y, minEdge, maxEdge - r.height),
          });
          return;
        }
        if (mode === 'rotate') return;
        const next = resizeCrop({
          rect: r,
          mode,
          point,
          origin,
          delta: local(current, start.angle),
          startDelta: local(start.point, start.angle),
          angle: start.angle,
          width,
          height,
          overscan,
          ratio,
          lockRatio: event.shiftKey,
          fixedFrame,
        });
        if (next) onChange(next);
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        if (drag.current?.mode === 'rotate') onRotate(drag.current.angle);
        else if (drag.current) onChange(drag.current.rect);
        drag.current = null;
      }}
    >
      <rect
        x={minEdge * width - 12}
        y={minEdge * height - 12}
        width={(maxEdge - minEdge) * width + 24}
        height={(maxEdge - minEdge) * height + 24}
        fill="transparent"
        pointerEvents="all"
        style={{ cursor: rotateCursor }}
      />
      <mask id={maskId} maskUnits="userSpaceOnUse" {...shadeBounds}>
        <rect {...shadeBounds} fill="white" />
        <rect
          x={cropX}
          y={cropY}
          width={cropWidth}
          height={cropHeight}
          fill="black"
          transform={frameTransform}
        />
      </mask>
      <rect
        {...shadeBounds}
        fill="black"
        fillOpacity={0.55}
        mask={`url(#${maskId})`}
        pointerEvents="none"
      />
      {referenceArea && (
        <rect
          x={referenceArea.rect.x * width}
          y={referenceArea.rect.y * height}
          width={referenceArea.rect.width * width}
          height={referenceArea.rect.height * height}
          fill="none"
          stroke="white"
          strokeDasharray="5 4"
          transform={`rotate(${referenceArea.angle} ${(referenceArea.rect.x + referenceArea.rect.width / 2) * width} ${(referenceArea.rect.y + referenceArea.rect.height / 2) * height})`}
          pointerEvents="none"
        />
      )}
      <g transform={frameTransform}>
        <rect
          data-crop="move"
          pointerEvents="all"
          className="cursor-move"
          fill="transparent"
          stroke="white"
          x={cropX}
          y={cropY}
          width={cropWidth}
          height={cropHeight}
        />
        {showThirds && (
          <g
            aria-hidden="true"
            pointerEvents="none"
            stroke="var(--color-caption-white)"
            strokeWidth={0.75}
          >
            {[1 / 3, 2 / 3].map((fraction) => {
              const vertical = cropX + cropWidth * fraction;
              const horizontal = cropY + cropHeight * fraction;
              return (
                <g key={fraction}>
                  <line
                    x1={vertical}
                    y1={cropY}
                    x2={vertical}
                    y2={cropY + cropHeight}
                  />
                  <line
                    x1={cropX}
                    y1={horizontal}
                    x2={cropX + cropWidth}
                    y2={horizontal}
                  />
                </g>
              );
            })}
          </g>
        )}
        {handles.map((handle) => {
          const hx =
            (rect.x +
              rect.width *
                (handle.includes('w') ? 0 : handle.includes('e') ? 1 : 0.5)) *
            width;
          const hy =
            (rect.y +
              rect.height *
                (handle.includes('n') ? 0 : handle.includes('s') ? 1 : 0.5)) *
            height;
          const edge = handle.length === 1;
          const horizontal = handle === 'n' || handle === 's';
          const w =
            edge && horizontal ? Math.max(0, rect.width * width - 16) : 16;
          const h =
            edge && !horizontal ? Math.max(0, rect.height * height - 16) : 16;
          return (
            <g key={handle}>
              <rect
                data-crop={handle}
                pointerEvents="all"
                fill="transparent"
                style={{ cursor: `${handle}-resize` }}
                x={hx - w / 2}
                y={hy - h / 2}
                width={w}
                height={h}
              />
              <rect
                pointerEvents="none"
                fill="white"
                x={hx - 3}
                y={hy - 3}
                width={6}
                height={6}
              />
            </g>
          );
        })}
      </g>
    </svg>
  );
}
