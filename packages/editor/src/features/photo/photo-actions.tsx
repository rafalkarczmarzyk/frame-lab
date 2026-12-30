import { FolderOpen, Plus, Save, Trash2, X } from 'lucide-react';
import { PhotoIcon } from '@/components/icons/photo-icon';
import { SplitButton } from '@/components/ui/split-button';
import { photoFormats } from '@/lib/platform';

export function PhotoActions({
  hasPhoto,
  hasRoll = false,
  loading = false,
  onOpen,
  onNewRoll,
  onOpenRoll,
  onRollSettings,
  onClose,
  onSaveEdits,
  saveLabel = 'Save edits',
  photoCount = hasPhoto ? 1 : 0,
  onDisposeRoll,
}: {
  hasPhoto: boolean;
  hasRoll?: boolean;
  loading?: boolean;
  onOpen: () => void;
  onNewRoll?: () => void;
  onOpenRoll?: () => void;
  onRollSettings?: () => void;
  onClose: () => void;
  onSaveEdits?: () => void;
  saveLabel?: string;
  photoCount?: number;
  onDisposeRoll?: () => void;
}) {
  return (
    <SplitButton
      variant="outline"
      size="sm"
      aria-label="Add scans"
      menuLabel="Photo actions"
      primaryTooltip={`Add ${photoFormats()} photos to the ${hasRoll ? 'current roll' : 'session'}`}
      onClick={onOpen}
      disabled={loading}
      items={[
        ...(onNewRoll
          ? [{ label: 'Create roll', icon: <Plus />, onSelect: onNewRoll }]
          : []),
        ...(onOpenRoll
          ? [
              {
                label: 'Open roll',
                icon: <FolderOpen />,
                onSelect: onOpenRoll,
              },
            ]
          : []),
        ...(onRollSettings
          ? [{ label: 'Roll settings…', onSelect: onRollSettings }]
          : []),
        ...(onSaveEdits
          ? [
              {
                label: saveLabel,
                icon: <Save />,
                disabled: !hasRoll && !hasPhoto,
                disabledReason: 'No photo is open',
                onSelect: onSaveEdits,
              },
            ]
          : []),
        {
          label: hasRoll ? 'Remove from roll' : 'Close photo',
          icon: <X />,
          disabled: !hasPhoto,
          disabledReason: 'No photo is open',
          onSelect: onClose,
        },
        ...(onDisposeRoll
          ? [
              {
                label: hasRoll ? 'Close roll…' : 'Dispose roll…',
                icon: <Trash2 />,
                disabled: !hasRoll && photoCount === 0,
                disabledReason: 'No photos are open',
                onSelect: onDisposeRoll,
              },
            ]
          : []),
      ]}
    >
      <PhotoIcon className="lg:hidden" />
      <span className="hidden lg:inline">Add scans</span>
    </SplitButton>
  );
}
