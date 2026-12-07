import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Switch } from '../ui/switch';

interface SidebarSectionProps {
  id: string;
  title: string;
  icon?: ReactNode;
  iconTone?:
    | 'photo'
    | 'caption'
    | 'typography'
    | 'sizing'
    | 'position'
    | 'export'
    | 'primary';
  defaultOpen?: boolean;
  collapsible?: boolean;
  description?: string;
  hideHeading?: boolean;
  children: ReactNode;
  surface?: 'default' | 'container';
  contentPadding?: 'default' | 'none';
  moduleSwitch?: {
    checked: boolean;
    onCheckedChange(checked: boolean): void;
    disabled?: boolean;
    editableWhenOff?: boolean;
  };
}

/** Native details gives keyboard access and keeps editor controls mounted. */
export function SidebarSection({
  id,
  title,
  icon,
  iconTone,
  defaultOpen = true,
  collapsible = true,
  description,
  hideHeading = false,
  children,
  surface = 'default',
  contentPadding = 'default',
  moduleSwitch,
}: SidebarSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const Root = collapsible ? 'details' : 'section';
  const Heading = collapsible ? 'summary' : 'div';
  const hasSwitch = !!moduleSwitch && !hideHeading;
  const section = (
    <Root
      data-section={id}
      aria-label={hideHeading ? title : undefined}
      open={collapsible ? open : undefined}
      onToggle={(event) => {
        const next = event.currentTarget.open;
        setOpen(next);
      }}
      className={`group/section mx-3 ${id === 'selected-container' ? '-mt-1 mb-3' : 'my-3'} overflow-hidden rounded-xl ${surface === 'container' ? 'border border-container-settings-border bg-container-settings-base' : 'bg-accordion-base'}`}
    >
      {!hideHeading && (
        <Heading
          className={`control-disclosure flex ${collapsible ? 'cursor-pointer' : ''} list-none items-center gap-3 px-4 py-3.5 ${hasSwitch && !collapsible ? 'pr-20' : ''} text-xs font-semibold [&::-webkit-details-marker]:hidden`}
        >
          {icon && (
            <span
              aria-hidden="true"
              className={`flex size-7 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4 ${
                iconTone
                  ? {
                      primary:
                        'bg-button-primary-base text-button-primary-text',
                      photo: 'bg-section-photo text-section-icon',
                      caption: 'bg-section-caption text-section-icon',
                      typography: 'bg-section-typography text-section-icon',
                      sizing: 'bg-section-sizing text-section-icon-dark',
                      position: 'bg-section-position text-section-icon',
                      export: 'bg-section-export text-button-primary-text',
                    }[iconTone]
                  : 'bg-accordion-icon-base text-accordion-icon'
              }`}
            >
              {icon}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block font-display text-sm leading-6 font-semibold text-accordion-label">
              {title}
            </span>
            {description && (
              <span className="mt-1 block truncate text-xs font-normal text-content-secondary">
                {description}
              </span>
            )}
          </span>
          {hasSwitch && collapsible && <span className="w-11 shrink-0" />}
          {collapsible && (
            <ChevronDown
              aria-hidden="true"
              className="size-3.5 shrink-0 text-content-muted -rotate-90 transition-transform group-open/section:rotate-0 motion-reduce:transition-none"
            />
          )}
        </Heading>
      )}
      <div
        className={
          contentPadding === 'none'
            ? ''
            : surface === 'container'
              ? '[&>details]:mx-2 [&>details]:my-2'
              : 'px-4 pt-2 pb-4'
        }
      >
        {moduleSwitch ? (
          <fieldset
            className="min-w-0"
            disabled={!moduleSwitch.checked && !moduleSwitch.editableWhenOff}
          >
            {children}
          </fieldset>
        ) : (
          children
        )}
      </div>
    </Root>
  );
  if (!hasSwitch || !moduleSwitch) return section;
  return (
    <div className="relative flow-root">
      <Switch
        label={`${title} enabled`}
        checked={moduleSwitch.checked}
        disabled={moduleSwitch.disabled}
        onCheckedChange={moduleSwitch.onCheckedChange}
        hideLabel
        className={`absolute z-10 top-[27px] ${collapsible ? 'right-[54px]' : 'right-7'}`}
      />
      {section}
    </div>
  );
}
