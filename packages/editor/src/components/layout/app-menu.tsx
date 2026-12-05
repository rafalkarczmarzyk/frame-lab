import { ActionMenu, type ActionMenuItem } from '@/components/ui/action-menu';
import type { ReactNode } from 'react';

export function AppMenu({
  label,
  items,
  icon,
}: {
  label: string;
  items: readonly ActionMenuItem[];
  icon?: ReactNode;
}) {
  return (
    <ActionMenu
      label={label}
      tooltip=""
      items={items}
      align="start"
      triggerContent={
        icon ? (
          <>
            {icon}
            {label}
          </>
        ) : (
          label
        )
      }
      triggerAppearance={{ variant: 'segment', size: 'sm' }}
      triggerClassName="h-7 min-h-0 shrink-0 rounded px-2 aria-expanded:bg-menu-item-hover"
    />
  );
}
