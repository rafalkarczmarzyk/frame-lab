import { Tooltip } from './tooltip';
import type { ComponentProps } from 'react';
import type { Margins } from '../../../../core/src/sizing';
import { cn } from '@/lib/utils';
export interface MarginHandleProps extends Omit<
  ComponentProps<'button'>,
  'value'
> {
  side: keyof Margins;
  position: number;
  value: number;
  max: number;
  unitLabel: string;
  active?: boolean;
  showLabel?: boolean;
}
/** Visual handle; the owning editor supplies its value and interaction handlers. */
export function MarginHandle({
  side,
  position,
  value,
  max,
  unitLabel,
  active = false,
  showLabel = false,
  className,
  ...props
}: MarginHandleProps) {
  const horizontal = side === 'left' || side === 'right';
  return (
    <Tooltip
      content={`${side.charAt(0).toUpperCase() + side.slice(1)} margin · ${Number(value.toFixed(6))} ${unitLabel}`}
    >
      <button
        type="button"
        role="slider"
        aria-label={`${side.charAt(0).toUpperCase() + side.slice(1)} margin`}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${Number(value.toFixed(6))} ${unitLabel}`}
        aria-orientation={horizontal ? 'horizontal' : 'vertical'}
        className={cn(
          'absolute z-10 flex touch-none items-center justify-center rounded-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-input-focus-ring disabled:cursor-default',
          horizontal ? 'cursor-ew-resize' : 'cursor-ns-resize',
          active ? 'text-accent-color' : 'text-content-primary',
          className,
        )}
        style={
          horizontal
            ? { left: position - 16, bottom: 0, width: 32, height: 28 }
            : { top: position - 16, right: 0, width: 28, height: 32 }
        }
        {...props}
      >
        <MarginHandleMarker
          direction={horizontal ? 'down' : 'right'}
          label={showLabel ? side[0]!.toUpperCase() : undefined}
        />
      </button>
    </Tooltip>
  );
}

/** The ruler marker is shared by margin and input level handles. */
export function MarginHandleMarker({
  direction,
  label,
  labelClassName,
  outlined = false,
  square = label !== undefined,
}: {
  direction: 'up' | 'down' | 'right';
  label?: string;
  labelClassName?: string;
  outlined?: boolean;
  square?: boolean;
}) {
  if (direction === 'up' && square) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 24"
        width={16}
        height={24}
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2"
      >
        <path
          d="M8 0.5 15.5 8.5V22a1.5 1.5 0 0 1-1.5 1.5H2A1.5 1.5 0 0 1 0.5 22V8.5Z"
          fill="currentColor"
          className={outlined ? 'stroke-guide-outline' : undefined}
          strokeWidth={outlined ? 0.6 : undefined}
        />
        {label && (
          <text
            x="8"
            y="15"
            textAnchor="middle"
            dominantBaseline="central"
            className={cn(
              'fill-current text-[9px] font-semibold text-button-primary-text',
              labelClassName,
            )}
          >
            {label}
          </text>
        )}
      </svg>
    );
  }
  const horizontal = direction !== 'right';
  return (
    <>
      {square && (
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute flex size-4 items-center justify-center rounded-sm bg-current',
            outlined && 'ring-1 ring-inset ring-guide-outline',
            direction === 'up'
              ? 'top-[6px] left-1/2 -translate-x-1/2'
              : direction === 'down'
                ? 'bottom-[6px] left-1/2 -translate-x-1/2'
                : 'top-1/2 right-[6px] -translate-y-1/2',
          )}
        >
          {label && (
            <span
              className={cn(
                'text-[9px] font-semibold leading-none text-button-primary-text',
                labelClassName,
              )}
            >
              {label}
            </span>
          )}
        </span>
      )}
      <svg
        aria-hidden="true"
        width={horizontal ? 10 : 6}
        height={horizontal ? 6 : 10}
        viewBox={horizontal ? '0 0 10 6' : '0 0 6 10'}
        className={cn(
          'pointer-events-none absolute',
          direction === 'up'
            ? 'top-0 left-1/2 -translate-x-1/2 rotate-180'
            : direction === 'down'
              ? 'bottom-0 left-1/2 -translate-x-1/2'
              : 'top-1/2 right-0 -translate-y-1/2',
        )}
      >
        <path
          d={horizontal ? 'M0 0H10L5 6Z' : 'M0 0V10L6 5Z'}
          fill="currentColor"
          className={outlined ? 'stroke-guide-outline' : undefined}
          strokeWidth={outlined ? 0.6 : undefined}
        />
      </svg>
    </>
  );
}
