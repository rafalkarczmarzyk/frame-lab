import { Field } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { InlineInputGroup } from '@/components/ui/inline-input-group';
import { Pipette } from 'lucide-react';
import type { ReactNode } from 'react';

export function PhotoSampleField({
  label,
  tooltip,
  active,
  disabled,
  onPick,
  children,
}: {
  label: string;
  tooltip: string;
  active: boolean;
  disabled: boolean;
  onPick: () => void;
  children?: ReactNode;
}) {
  return (
    <Field label={label} className={children ? undefined : 'text-center'}>
      {(id) => (
        <InlineInputGroup
          className={
            children
              ? 'control-segments w-full justify-between'
              : 'control-segments mx-auto w-fit'
          }
        >
          <IconButton
            id={id}
            label={label}
            tooltip={tooltip}
            className="control-segment"
            aria-pressed={active}
            disabled={disabled}
            onClick={onPick}
          >
            {!active && <Pipette aria-hidden="true" />}
          </IconButton>
          {children}
        </InlineInputGroup>
      )}
    </Field>
  );
}
