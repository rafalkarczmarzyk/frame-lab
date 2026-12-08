import { useRef, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Tooltip } from './tooltip';
import { NumberField } from './number-field';
import { Slider } from './slider';
import { InlineInputGroup } from './inline-input-group';

/** Consistent labeled slider and numeric input used for inspector adjustments. */
export function RangeField({
  label,
  id,
  valueText,
  value,
  onValueChange,
  interaction,
  min = 0,
  max = 100,
  step = 1,
  inputStep = step,
  sliderMax,
  resetValue,
  unit,
  disabled = false,
  inputLabel = `${label} value`,
  icon,
  tooltip,
  thumb,
}: {
  label: string;
  id?: string;
  valueText?: string;
  value: number;
  onValueChange: (value: number) => void;
  interaction?: { begin(): void; commit(): void; cancel(): void };
  min?: number;
  max?: number;
  step?: number;
  inputStep?: number;
  sliderMax?: number;
  resetValue?: number;
  unit?: string;
  disabled?: boolean;
  inputLabel?: string;
  icon?: ReactNode;
  tooltip?: string;
  thumb?: ComponentProps<typeof Slider>['thumb'];
}) {
  const pointer = useRef<number | null>(null);
  const typing = useRef(false);
  const cancelled = useRef(false);
  const change = (next: number) => {
    if (!cancelled.current) onValueChange(next);
  };
  const handlers: ComponentProps<typeof InlineInputGroup> = interaction
    ? {
        onPointerDownCapture(event) {
          if (
            disabled ||
            event.button !== 0 ||
            !(event.target instanceof Element) ||
            !event.target.closest('.control-slider, button')
          )
            return;
          if (pointer.current !== null) return;
          pointer.current = event.pointerId;
          cancelled.current = false;
          interaction.begin();
        },
        onPointerUp(event) {
          if (pointer.current !== event.pointerId) return;
          pointer.current = null;
          if (!cancelled.current) interaction.commit();
          cancelled.current = false;
        },
        onPointerCancel(event) {
          if (pointer.current !== event.pointerId) return;
          pointer.current = null;
          cancelled.current = false;
          interaction.cancel();
        },
        onLostPointerCapture(event) {
          if (pointer.current !== event.pointerId) return;
          pointer.current = null;
          if (!cancelled.current) interaction.commit();
          cancelled.current = false;
        },
        onFocus(event) {
          if (
            event.target instanceof HTMLInputElement &&
            pointer.current === null
          ) {
            typing.current = true;
            interaction.begin();
          }
        },
        onBlur(event) {
          if (event.target instanceof HTMLInputElement && typing.current) {
            typing.current = false;
            if (pointer.current === null && !cancelled.current)
              interaction.commit();
          }
        },
        onKeyDownCapture(event) {
          if (
            event.key !== 'Escape' ||
            (!typing.current && pointer.current === null)
          )
            return;
          event.preventDefault();
          event.stopPropagation();
          cancelled.current = true;
          interaction.cancel();
          if (typing.current && event.target instanceof HTMLElement)
            event.target.blur();
          if (pointer.current === null) cancelled.current = false;
        },
      }
    : {};
  const slider = (
    <Slider
      id={id}
      thumb={thumb}
      label={label}
      valueText={valueText}
      onReset={
        resetValue === undefined || value === resetValue
          ? undefined
          : () => change(resetValue)
      }
      value={Math.max(min, Math.min(value, sliderMax ?? max))}
      onValueChange={change}
      min={min}
      max={sliderMax ?? max}
      step={step}
      disabled={disabled}
    />
  );
  const field = (
    <NumberField
      label={inputLabel}
      hideLabel
      value={value}
      onValueChange={change}
      min={min}
      max={max}
      step={inputStep}
      unit={unit}
      disabled={disabled}
    />
  );
  const iconElement = icon && (
    <span className="inline-flex size-4 items-center justify-center text-content-secondary">
      {icon}
    </span>
  );

  return (
    <InlineInputGroup
      {...handlers}
      label={label}
      className={cn(
        'grid gap-2',
        icon
          ? 'grid-cols-[1rem_minmax(0,1fr)_5rem]'
          : 'grid-cols-[minmax(0,1fr)_6rem]',
      )}
    >
      {iconElement &&
        (tooltip ? (
          <Tooltip content={tooltip}>{iconElement}</Tooltip>
        ) : (
          iconElement
        ))}
      {tooltip ? <Tooltip content={tooltip}>{slider}</Tooltip> : slider}
      {tooltip ? <Tooltip content={tooltip}>{field}</Tooltip> : field}
    </InlineInputGroup>
  );
}
