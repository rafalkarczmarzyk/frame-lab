import * as SliderPrimitive from '@radix-ui/react-slider';
import { useRef, useState } from 'react';
import { MarginHandleMarker } from './margin-handle';
import { Tooltip } from './tooltip';
import { cn } from '@/lib/utils';

type Endpoint = {
  label: string;
  value: number;
  valueText?: string;
  onValueChange: (value: number) => void;
  interaction?: { begin(): void; commit(): void; cancel(): void };
};

/** Independently focusable handles on a shared axis. */
export function RangeSlider({
  label,
  lower,
  middle,
  upper,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
}: {
  label: string;
  lower: Endpoint;
  middle?: Endpoint;
  upper: Endpoint;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}) {
  const pointer = useRef<number | null>(null);
  const cancelledDrag = useRef(false);
  const [active, setActive] = useState<number>();
  const bound = (value: number) => Math.min(max, Math.max(min, value));
  const low = bound(lower.value);
  const high = bound(upper.value);
  const endpoints = middle ? [lower, middle, upper] : [lower, upper];
  function finish(index: number, cancel = false) {
    if (pointer.current === null) return;
    pointer.current = null;
    setActive(undefined);
    const interaction = endpoints[index]?.interaction;
    if (cancel) interaction?.cancel();
    else interaction?.commit();
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="relative h-7 data-[disabled]:opacity-40"
      data-disabled={disabled ? '' : undefined}
    >
      {endpoints.map((endpoint, index) => (
        <SliderPrimitive.Root
          key={endpoint.label}
          className="control-slider pointer-events-none absolute inset-0 flex touch-none select-none items-center focus-within:z-10 data-[dragging]:z-20"
          data-dragging={active === index ? '' : undefined}
          disabled={disabled}
          min={min}
          max={max}
          step={step}
          value={[bound(endpoint.value)]}
          onValueChange={([next]) => {
            if (next === undefined || cancelledDrag.current) return;
            endpoint.onValueChange(
              endpoint === lower
                ? Math.min(next, high)
                : endpoint === upper
                  ? Math.max(next, low)
                  : Math.max(low, Math.min(next, high)),
            );
          }}
          onPointerDownCapture={(event) => {
            if (disabled || event.button !== 0 || pointer.current !== null)
              return;
            cancelledDrag.current = false;
            pointer.current = event.pointerId;
            setActive(index);
            endpoint.interaction?.begin();
          }}
          onPointerUpCapture={(event) => {
            cancelledDrag.current = false;
            if (event.pointerId === pointer.current) finish(index);
          }}
          onPointerCancelCapture={(event) => {
            cancelledDrag.current = false;
            if (event.pointerId === pointer.current) finish(index, true);
          }}
          onLostPointerCapture={(event) => {
            cancelledDrag.current = false;
            if (event.pointerId === pointer.current) finish(index);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || active !== index) return;
            event.preventDefault();
            event.stopPropagation();
            cancelledDrag.current = true;
            finish(index, true);
          }}
        >
          <Tooltip
            content={`${endpoint.label} · ${endpoint.valueText ?? endpoint.value}`}
            disabled={disabled || active !== undefined}
          >
            <SliderPrimitive.Thumb
              aria-label={endpoint.label}
              aria-valuetext={endpoint.valueText}
              className={cn(
                'pointer-events-auto relative block h-7 w-5 cursor-ew-resize rounded-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-input-focus-ring data-[disabled]:pointer-events-none',
                endpoint === lower
                  ? 'text-level-light-label'
                  : endpoint === upper
                    ? 'text-white'
                    : 'text-level-marker-muted',
              )}
            >
              <MarginHandleMarker
                direction="up"
                label={
                  endpoint === lower ? 'B' : endpoint === upper ? 'W' : 'G'
                }
                labelClassName={
                  endpoint === lower ? 'text-white' : 'text-black'
                }
                outlined
              />
            </SliderPrimitive.Thumb>
          </Tooltip>
        </SliderPrimitive.Root>
      ))}
    </div>
  );
}
