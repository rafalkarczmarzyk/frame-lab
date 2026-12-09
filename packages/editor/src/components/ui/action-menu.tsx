import { Tooltip } from './tooltip';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, Ellipsis } from 'lucide-react';
import type { ComponentProps } from 'react';
import { Button } from './button';
import { IconButton } from './icon-button';

interface ActionMenuItemBase {
  label: string;
  id?: string;
  icon?: ReactNode;
  disabled?: boolean;
  disabledReason?: string;
  separatorBefore?: boolean;
}

type ActionMenuCommand = ActionMenuItemBase & {
  onSelect: () => void;
  checked?: boolean;
  checkRole?: 'checkbox' | 'radio';
  submenu?: never;
};

export type ActionMenuItem =
  | ActionMenuCommand
  | (ActionMenuItemBase & {
      submenu: readonly ActionMenuCommand[];
      onSelect?: never;
      checked?: never;
      checkRole?: never;
    });

const enabledMenuItems = '[role^="menuitem"]:not(:disabled)';

/** Small action menu, kept outside scrolling rows and within the viewport. */
export function ActionMenu({
  label,
  items,
  triggerIcon,
  triggerContent,
  triggerClassName,
  align = 'end',
  disabled,
  triggerAppearance,
  tooltip = label,
}: {
  label: string;
  tooltip?: string;
  triggerIcon?: ReactNode;
  triggerContent?: ReactNode;
  triggerClassName?: string;
  align?: 'start' | 'end';
  disabled?: boolean;
  triggerAppearance?: Pick<
    ComponentProps<typeof Button>,
    'variant' | 'size' | 'color'
  >;
  items: readonly ActionMenuItem[];
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const [submenuLabel, setSubmenuLabel] = useState<string>();
  const parentItem = items.find((item) => item.label === submenuLabel);
  const visibleItems = parentItem?.submenu ?? items;
  const returnToItem = useRef<string>(undefined);
  const lastItem = useRef(false);
  const close = (restore = false) => {
    setOpen(false);
    setSubmenuLabel(undefined);
    if (restore) trigger.current?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    if (!open || !trigger.current || !menu.current) return;
    const place = () => {
      if (!trigger.current || !menu.current) return;
      const box = trigger.current.getBoundingClientRect();
      const bounds = menu.current.getBoundingClientRect();
      setPosition({
        left: Math.max(
          8,
          Math.min(
            align === 'start' ? box.left : box.right - bounds.width,
            window.innerWidth - bounds.width - 8,
          ),
        ),
        top: Math.max(
          8,
          Math.min(
            window.innerHeight - bounds.height - 8,
            box.bottom + bounds.height + 4 > window.innerHeight - 8
              ? box.top - bounds.height - 4
              : box.bottom + 4,
          ),
        ),
      });
    };
    place();
    const buttons =
      menu.current.querySelectorAll<HTMLButtonElement>(enabledMenuItems);
    const previous = Array.from(buttons).find(
      (button) => button.textContent === returnToItem.current,
    );
    returnToItem.current = undefined;
    (
      previous ??
      buttons[lastItem.current ? buttons.length - 1 : 0] ??
      menu.current
    ).focus({
      preventScroll: true,
    });
    // A trigger may still be scrolling into view when its click opens the menu.
    // Follow that movement instead of dismissing the new menu on a late event.
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [align, open, submenuLabel]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent | FocusEvent) => {
      if (
        event.target instanceof Node &&
        !menu.current?.contains(event.target) &&
        !trigger.current?.contains(event.target)
      ) {
        setOpen(false);
        setSubmenuLabel(undefined);
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);
  const Trigger = triggerAppearance ? Button : IconButton;
  return (
    <>
      <Tooltip content={tooltip} disabled={open || !tooltip}>
        <Trigger
          {...triggerAppearance}
          ref={trigger}
          aria-label={label}
          title=""
          label={label}
          disabled={disabled}
          className={triggerClassName}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => {
            lastItem.current = false;
            if (open) close();
            else setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && open) {
              event.preventDefault();
              event.stopPropagation();
              close(true);
              return;
            }
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            event.preventDefault();
            lastItem.current = event.key === 'ArrowUp';
            setOpen(true);
          }}
        >
          {triggerContent ?? triggerIcon ?? <Ellipsis />}
        </Trigger>
      </Tooltip>
      {open &&
        createPortal(
          <div
            ref={menu}
            id={id}
            role="menu"
            tabIndex={-1}
            aria-label={submenuLabel ?? label}
            aria-description={
              visibleItems
                .filter((item) => item.disabled && item.disabledReason)
                .map((item) => `${item.label}: ${item.disabledReason}`)
                .join('. ') || undefined
            }
            className="fixed z-50 min-w-40 rounded-lg border border-panel-border bg-menu-base p-1 text-menu-text shadow-menu"
            style={position}
            onKeyDown={(event) => {
              const buttons = Array.from(
                menu.current!.querySelectorAll<HTMLButtonElement>(
                  enabledMenuItems,
                ),
              );
              const index = buttons.indexOf(
                document.activeElement as HTMLButtonElement,
              );
              const next =
                event.key === 'ArrowDown'
                  ? (index + 1) % buttons.length
                  : event.key === 'ArrowUp'
                    ? (index - 1 + buttons.length) % buttons.length
                    : event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? buttons.length - 1
                        : null;
              if (next !== null) {
                event.preventDefault();
                buttons[next]?.focus();
              }
              if (
                event.key === 'ArrowRight' &&
                document.activeElement?.getAttribute('aria-haspopup') === 'menu'
              ) {
                event.preventDefault();
                (document.activeElement as HTMLButtonElement).click();
              }
              if (
                submenuLabel &&
                (event.key === 'ArrowLeft' || event.key === 'Escape')
              ) {
                event.preventDefault();
                event.stopPropagation();
                returnToItem.current = submenuLabel;
                setSubmenuLabel(undefined);
                return;
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                close(true);
              }
              if (event.key === 'Tab') {
                // Restore the trigger before native Tab moves to its next/previous sibling.
                close(true);
              }
            }}
          >
            {submenuLabel && (
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className="control-button flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs hover:bg-menu-item-hover focus-visible:bg-menu-item-hover"
                onClick={() => {
                  returnToItem.current = submenuLabel;
                  setSubmenuLabel(undefined);
                }}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                {label}
              </button>
            )}
            {visibleItems.map((item) => (
              <div key={item.id ?? item.label}>
                {item.separatorBefore && (
                  <div
                    role="separator"
                    className="my-1 border-t border-panel-border"
                  />
                )}
                <Tooltip
                  disabled={!item.disabledReason || !item.disabled}
                  content={item.disabledReason}
                >
                  <span className="block">
                    <button
                      type="button"
                      role={
                        item.checkRole
                          ? `menuitem${item.checkRole}`
                          : 'menuitem'
                      }
                      aria-checked={item.checked}
                      aria-haspopup={item.submenu ? 'menu' : undefined}
                      aria-expanded={item.submenu ? false : undefined}
                      disabled={item.disabled}
                      tabIndex={-1}
                      className="control-button flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs control-min-height enabled:hover:bg-menu-item-hover disabled:opacity-40 focus-visible:bg-menu-item-hover focus-visible:outline-2 focus-visible:outline-input-focus-ring [&_svg]:size-4"
                      onClick={() => {
                        if (item.submenu) {
                          lastItem.current = false;
                          setSubmenuLabel(item.label);
                          return;
                        }
                        close(true);
                        item.onSelect();
                      }}
                    >
                      {item.checkRole && (
                        <span className="size-4 shrink-0" aria-hidden="true">
                          {item.checked && <Check />}
                        </span>
                      )}
                      {item.icon}
                      {item.label}
                      {item.submenu && (
                        <ChevronRight className="ml-auto" aria-hidden="true" />
                      )}
                    </button>
                  </span>
                </Tooltip>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
