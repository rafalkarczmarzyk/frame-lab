import { useId, type ComponentProps, type ReactNode } from 'react';
import { Modal } from './modal';
import { Button } from './button';

/** Mount while a decision is pending; the caller owns the action and errors. */
export function ConfirmationDialog({
  title,
  description,
  confirmLabel,
  confirmColor,
  cancelLabel = 'Cancel',
  busy = false,
  alternate,
  error,
  onConfirm,
  onCancel,
}: {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  confirmColor?: ComponentProps<typeof Button>['color'];
  cancelLabel?: string;
  busy?: boolean;
  alternate?: { label: string; onSelect(): void };
  error?: string;
  onConfirm(): void;
  onCancel(): void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  return (
    <Modal
      titleId={titleId}
      descriptionId={descriptionId}
      onClose={onCancel}
      busy={busy}
    >
      <div className="space-y-4 p-8">
        <h2 id={titleId} className="font-display text-xl font-semibold">
          {title}
        </h2>
        <p id={descriptionId} className="text-sm text-content-secondary">
          {description}
        </p>
        {error && (
          <p
            role="alert"
            className="whitespace-pre-line text-sm text-content-primary"
          >
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </Button>
          {alternate && (
            <Button
              disabled={busy}
              variant="outline"
              onClick={alternate.onSelect}
            >
              {alternate.label}
            </Button>
          )}
          <Button color={confirmColor} disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
