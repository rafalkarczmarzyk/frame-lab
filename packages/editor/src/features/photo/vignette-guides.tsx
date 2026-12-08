import { useLayoutEffect, useRef, type PointerEvent } from 'react';
import { type VignetteCorrection } from '../../../../core/src/vignette';
import {
  projectVignetteGuides,
  vignetteGuideValue,
  type CropTransform,
  type Size,
  type VignetteControl,
} from './vignette-guide-geometry';

export type { VignetteControl } from './vignette-guide-geometry';

type GuideInteraction = {
  begin(field: VignetteControl): void;
  change(field: VignetteControl, value: number): void;
  finish(cancel: boolean): void;
};

const rings = [
  {
    field: 'startRadius',
    label: 'Start Radius',
    color: 'var(--vignette-start-guide)',
    direction: 1,
  },
  {
    field: 'fullStrengthRadius',
    label: 'Full Strength Radius',
    color: 'var(--vignette-full-guide)',
    direction: -1,
  },
] as const;

export function VignetteGuides({
  correction,
  scan,
  image,
  viewport,
  view,
  crop,
  editing,
  interaction,
}: {
  correction: VignetteCorrection;
  scan: Size;
  image: Size;
  viewport: Size;
  view: { x: number; y: number; scale: number };
  crop?: CropTransform;
  editing?: boolean;
  interaction?: GuideInteraction;
}) {
  const drag = useRef<{
    id: number;
    field: VignetteControl;
    offset: number;
    finish: GuideInteraction['finish'];
  } | null>(null);
  useLayoutEffect(
    () => () => {
      const active = drag.current;
      drag.current = null;
      active?.finish(false);
    },
    [],
  );
  const { amount } = correction;
  const {
    x,
    y,
    halfWidth,
    halfHeight,
    radius,
    angle,
    diagonalX,
    diagonalY,
    diagonal,
    start,
    end,
    visibleLeft,
    visibleRight,
    visibleBottom,
    neutral,
    thumb,
  } = projectVignetteGuides(correction, scan, image, viewport, view, crop);
  const formattedAmount = `${amount.toFixed(2)} EV`;
  const svg = useRef<SVGSVGElement>(null);

  const pointer = (event: PointerEvent<SVGElement>) => {
    const rect = svg.current!.getBoundingClientRect();
    return {
      x: event.clientX - rect.left - x,
      y: event.clientY - rect.top - y,
    };
  };
  const change = (
    field: VignetteControl,
    point: { x: number; y: number },
    offset: number,
  ) => {
    interaction?.change(
      field,
      vignetteGuideValue(field, point, offset, radius, diagonal, correction),
    );
  };
  const startDrag = (
    event: PointerEvent<SVGElement>,
    field: VignetteControl,
  ) => {
    if (
      !interaction ||
      !svg.current ||
      drag.current ||
      event.button !== 0 ||
      event.defaultPrevented
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    const point = pointer(event);
    const offset = correction[field] - Math.hypot(point.x, point.y) / radius;
    svg.current.setPointerCapture(event.pointerId);
    interaction.begin(field);
    drag.current = {
      id: event.pointerId,
      field,
      offset,
      finish: interaction.finish,
    };
    if (field === 'amount') change(field, point, offset);
  };
  const finishDrag = (event: PointerEvent<SVGSVGElement>, cancel = false) => {
    if (drag.current?.id !== event.pointerId) return;
    const { finish } = drag.current;
    drag.current = null;
    finish(cancel);
  };

  return (
    <div
      className="pointer-events-none absolute inset-0 z-10"
      aria-hidden="true"
    >
      <svg
        ref={svg}
        onClick={(event) => event.stopPropagation()}
        onPointerMove={(event) => {
          if (drag.current?.id === event.pointerId)
            change(drag.current.field, pointer(event), drag.current.offset);
        }}
        onPointerUp={finishDrag}
        onPointerCancel={(event) => finishDrag(event, true)}
        onLostPointerCapture={finishDrag}
        className="absolute inset-0 touch-none"
        width={viewport.width}
        height={viewport.height}
        style={{ filter: 'drop-shadow(0 0 2px var(--color-caption-black))' }}
      >
        <g transform={`translate(${x} ${y})`} fill="none">
          <g transform={`rotate(${angle})`} stroke="var(--color-caption-white)">
            {!editing && (
              <rect
                x={-halfWidth}
                y={-halfHeight}
                width={2 * halfWidth}
                height={2 * halfHeight}
              />
            )}
            <path
              d={`M ${-diagonalX} ${-diagonalY} L ${diagonalX} ${diagonalY} M ${-diagonalX} ${diagonalY} L ${diagonalX} ${-diagonalY}`}
              strokeDasharray="5 4"
            />
          </g>
          {rings.map(({ field, color }) => (
            <g key={field}>
              <circle
                r={correction[field] * radius}
                stroke={color}
                strokeWidth={2}
              />
              {interaction && (
                <circle
                  r={correction[field] * radius}
                  stroke="transparent"
                  strokeWidth={12}
                  pointerEvents="stroke"
                  className="cursor-grab"
                  onPointerDown={(event) => startDrag(event, field)}
                />
              )}
            </g>
          ))}
          {rings.map(({ field, label, color, direction }) => {
            const fraction = correction[field] / 100;
            const handleX = direction * fraction * halfWidth;
            const handleY = -fraction * halfHeight;
            return (
              <g key={field}>
                <title>{label}</title>
                <circle
                  cx={handleX}
                  cy={handleY}
                  r={4}
                  fill={color}
                  pointerEvents={interaction ? 'all' : 'none'}
                  className={interaction ? 'cursor-grab' : undefined}
                  onPointerDown={(event) => startDrag(event, field)}
                />
              </g>
            );
          })}
          {interaction && (
            <g
              pointerEvents="all"
              className="cursor-pointer"
              onPointerDown={(event) => startDrag(event, 'amount')}
            >
              <title>{`Amount ${formattedAmount}`}</title>
              <line
                x1={start.x}
                y1={start.y}
                x2={end.x}
                y2={end.y}
                stroke="transparent"
                strokeWidth={14}
                pointerEvents="stroke"
              />
              <line
                x1={start.x}
                y1={start.y}
                x2={end.x}
                y2={end.y}
                stroke="var(--color-caption-black)"
                strokeWidth={5}
                pointerEvents="none"
              />
              <line
                x1={start.x}
                y1={start.y}
                x2={end.x}
                y2={end.y}
                stroke="var(--color-caption-white)"
                strokeWidth={2}
                pointerEvents="none"
              />
              <line
                x1={neutral.x}
                y1={neutral.y}
                x2={thumb.x}
                y2={thumb.y}
                stroke="var(--vignette-full-guide)"
                strokeWidth={2}
                pointerEvents="none"
              />
              <circle
                cx={thumb.x}
                cy={thumb.y}
                r={6}
                fill="none"
                stroke="var(--color-caption-white)"
                strokeWidth={2}
                pointerEvents="all"
                className="cursor-grab"
              />
            </g>
          )}
          <path
            d="M -7 0 H 7 M 0 -7 V 7"
            stroke="var(--color-caption-white)"
            strokeWidth={2}
          />
        </g>
      </svg>
      <div
        className="absolute flex justify-center px-2"
        style={{
          left: visibleLeft,
          width: Math.max(0, visibleRight - visibleLeft),
          bottom: viewport.height - visibleBottom + 8,
        }}
      >
        <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 rounded-md bg-panel-base px-3 py-1 text-xs text-content-primary">
          {rings.map(({ field, label, color }) => (
            <span
              key={field}
              className="inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span
                className="size-2 rounded-full border border-content-muted"
                style={{ backgroundColor: color }}
              />
              {label} <span className="tabular-nums">{correction[field]}%</span>
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            Amount <span className="tabular-nums">{formattedAmount}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
