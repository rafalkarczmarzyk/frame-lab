import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** Compact inline wrapper for related controls such as a toggle and its value. */
export function InlineInputGroup({
  children,
  label,
  className,
  ...props
}: ComponentProps<'div'> & { label?: string }) {
  return (
    <div
      {...props}
      role={label ? 'group' : undefined}
      aria-label={label}
      className={cn('inline-input-group', className)}
    >
      {children}
    </div>
  );
}
