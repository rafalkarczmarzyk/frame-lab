import type { ReactNode } from 'react';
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
  min = 0,
  max = 100,
  step = 1,
  sliderMax,
  resetValue,
  unit,
  disabled = false,
  inputLabel = `${label} value`,
  icon,
  tooltip,
}: {
  label: string;
  id?: string;
  valueText?: string;
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  sliderMax?: number;
  resetValue?: number;
  unit?: string;
  disabled?: boolean;
  inputLabel?: string;
  icon?: ReactNode;
  tooltip?: string;
}) {
  const slider = (
    <Slider
      id={id}
      label={label}
      valueText={valueText}
      onReset={
        resetValue === undefined || value === resetValue
          ? undefined
          : () => onValueChange(resetValue)
      }
      value={Math.max(min, Math.min(value, sliderMax ?? max))}
      onValueChange={onValueChange}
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
      onValueChange={onValueChange}
      min={min}
      max={max}
      step={step}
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
