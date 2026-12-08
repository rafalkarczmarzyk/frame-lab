import type { MouseEvent } from 'react';
import { ClipboardPaste, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/tooltip';

export function PhotoSettingsActions({
  copied,
  disabled = false,
  placement,
  onCopy,
  onPaste,
}: {
  copied: boolean;
  disabled?: boolean;
  placement: 'sidebar' | 'film';
  onCopy: () => void;
  onPaste: () => void;
}) {
  const openCopyDialog = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.focus();
    onCopy();
  };
  if (placement === 'sidebar')
    return (
      <>
        <Button
          className="min-w-0 flex-1"
          variant="outline"
          size="sm"
          icon={<Copy aria-hidden="true" />}
          disabled={disabled}
          aria-haspopup="dialog"
          onClick={openCopyDialog}
        >
          Copy settings
        </Button>
        <Button
          className="min-w-0 flex-1"
          variant="outline"
          size="sm"
          icon={<ClipboardPaste aria-hidden="true" />}
          disabled={disabled || !copied}
          onClick={onPaste}
        >
          Paste settings
        </Button>
      </>
    );

  return (
    <>
      <Tooltip
        content="Choose which settings to copy from this photo."
        disabledTrigger={disabled}
      >
        <button
          type="button"
          className="film-roll-settings-action"
          aria-label="Copy settings"
          disabled={disabled}
          aria-haspopup="dialog"
          onClick={openCopyDialog}
        >
          <Copy className="size-3" aria-hidden="true" /> Copy
        </button>
      </Tooltip>
      <Tooltip
        content={
          copied
            ? 'Apply the copied settings to this photo.'
            : 'Copy settings from a photo first, then paste them here.'
        }
        disabledTrigger={disabled || !copied}
      >
        <button
          type="button"
          className="film-roll-settings-action"
          aria-label="Paste settings"
          disabled={disabled || !copied}
          onClick={onPaste}
        >
          <ClipboardPaste className="size-3" aria-hidden="true" /> Paste
        </button>
      </Tooltip>
    </>
  );
}
