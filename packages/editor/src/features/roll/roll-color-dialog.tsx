import { useId } from 'react';
import { Check, X } from 'lucide-react';
import { FilmRollStart } from '@/components/brand/film-roll-start';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Modal } from '@/components/ui/modal';
import {
  rollColorName,
  rollColors,
  type FilmRollVariant,
} from '../../../../core/src/roll-colors';

export function RollColorDialog({
  value = 'film-base',
  onSelect,
  onClose,
}: {
  value?: FilmRollVariant;
  onSelect(color: FilmRollVariant): void;
  onClose(): void;
}) {
  const id = useId();
  return (
    <Modal
      titleId={id}
      onClose={onClose}
      closeOnBackdrop
      className="w-[min(940px,94vw)]"
    >
      <div className="space-y-4 p-4 sm:p-6">
        <header className="flex items-center justify-between gap-2">
          <h2 id={id} className="text-lg font-semibold">
            Roll color
          </h2>
          <IconButton label="Close roll colors" onClick={onClose}>
            <X aria-hidden="true" />
          </IconButton>
        </header>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,108px),1fr))] gap-2">
          {rollColors.map((color) => (
            <Button
              key={color}
              variant="outline"
              className="relative h-auto min-w-0 flex-col gap-1 px-2 py-2 text-xs"
              aria-pressed={value === color}
              onClick={() => onSelect(color)}
            >
              <span aria-hidden="true" className="block">
                <FilmRollStart className="block" variant={color} />
              </span>
              <span>{rollColorName(color)}</span>
              {value === color && (
                <Check className="absolute right-1 top-1" aria-hidden="true" />
              )}
            </Button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
