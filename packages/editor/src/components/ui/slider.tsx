import * as SliderPrimitive from '@radix-ui/react-slider';
import { useState, type ReactNode, type KeyboardEventHandler } from 'react';

export interface SliderMark {
  value: number;
  label?: ReactNode;
}

export function Slider({
  value,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
  label,
  id,
  marks = [],
  thumb = 'default',
  valueText,
  onKeyDown,
  resetValue,
  onReset,
}: {
  /** Domain default restored by double-clicking the thumb. */
  resetValue?: number;
  /** Custom reset for controls such as Fit zoom. */
  onReset?: () => void;
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  label: string;
  /** Accessible formatted value for transformed scales (for example logarithmic zoom). */
  valueText?: string;
  /** Optional domain increments for transformed scales; preventDefault owns a key. */
  onKeyDown?: KeyboardEventHandler<HTMLSpanElement>;
  id?: string;
  /** Optional visual ticks. Values outside min/max are omitted; labels do not snap the slider. */
  marks?: readonly SliderMark[];
  thumb?: 'default' | 'ring';
}) {
  const [dragging, setDragging] = useState(false);
  const visibleMarks =
    max > min
      ? marks.filter(
          (mark) =>
            Number.isFinite(mark.value) &&
            mark.value >= min &&
            mark.value <= max,
        )
      : [];
  return (
    <div
      className="slider-field w-full"
      data-thumb={thumb === 'ring' ? thumb : undefined}
    >
      <SliderPrimitive.Root
        id={id}
        onKeyDown={onKeyDown}
        data-dragging={dragging && !disabled ? '' : undefined}
        onPointerDownCapture={(event) => {
          if (!disabled && event.button === 0) setDragging(true);
        }}
        onPointerUpCapture={() => setDragging(false)}
        onPointerCancelCapture={() => setDragging(false)}
        onLostPointerCapture={() => setDragging(false)}
        value={[value]}
        onValueChange={(values) => {
          if (values[0] !== undefined) onValueChange(values[0]);
        }}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        className="control-slider control-height relative flex w-full touch-none select-none items-center data-[disabled]:opacity-40"
      >
        <SliderPrimitive.Track className="control-slider-track relative h-2 flex-1 rounded-full">
          <SliderPrimitive.Range className="control-slider-range absolute h-full rounded-full" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          aria-label={label}
          aria-valuetext={valueText}
          onDoubleClick={(event) => {
            if (disabled || event.currentTarget.closest('fieldset:disabled'))
              return;
            if (onReset) onReset();
            else if (resetValue !== undefined && resetValue !== value)
              onValueChange(resetValue);
          }}
          className="control-slider-thumb relative block h-5 rounded-full"
        />
      </SliderPrimitive.Root>
      {visibleMarks.length > 0 && (
        <div className="slider-scale" aria-label={`${label} scale`}>
          {visibleMarks.map((mark, index) => (
            <div
              className="slider-mark"
              key={`${mark.value}-${index}`}
              style={{ left: `${((mark.value - min) / (max - min)) * 100}%` }}
            >
              <span className="slider-tick" aria-hidden="true" />
              {mark.label != null && (
                <span className="slider-mark-label">{mark.label}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
