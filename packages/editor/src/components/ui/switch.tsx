import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Tooltip } from './tooltip';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  description?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
  hideLabel?: boolean;
  tooltip?: string;
}

/** Controlled, keyboard-accessible switch with a shared glass material. */
export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  id,
  className,
  hideLabel = false,
  tooltip,
}: SwitchProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const descriptionId = `${controlId}-description`;
  const control = (
    <button
      id={controlId}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={description ? descriptionId : undefined}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className="glass-switch shrink-0"
    >
      <span className="glass-switch-thumb" />
    </button>
  );
  return (
    <span
      className={cn(
        hideLabel
          ? 'inline-flex'
          : 'flex items-start justify-between gap-4 text-xs',
        className,
      )}
    >
      <span className={hideLabel ? 'sr-only' : 'min-w-0'}>
        <label
          htmlFor={controlId}
          className={cn(
            'block cursor-pointer leading-5',
            disabled && 'cursor-default opacity-50',
          )}
        >
          {label}
        </label>
        {description && (
          <span
            id={descriptionId}
            className="mt-1 block leading-5 text-content-secondary"
          >
            {description}
          </span>
        )}
      </span>
      {tooltip ? (
        <Tooltip content={tooltip} disabledTrigger={disabled}>
          {control}
        </Tooltip>
      ) : (
        control
      )}
    </span>
  );
}
