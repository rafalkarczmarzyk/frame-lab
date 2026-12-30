import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress-bar';
import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Floats above the current workspace without changing its geometry. */
export function PhotoLoadingIndicator({
  label = 'Preparing preview…',
  onCancel,
  progress,
  compact = false,
}: {
  label?: string;
  onCancel?: () => void;
  compact?: boolean;
  progress?: { done: number; total: number };
}) {
  const isCompact = compact && !progress;
  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-0 z-30 flex p-4',
        isCompact ? 'items-end justify-end' : 'items-center justify-center',
      )}
    >
      <div
        className={cn(
          'glass-popover pointer-events-auto flex max-w-full items-center rounded-2xl border border-panel-border text-center text-content-primary shadow-panel',
          isCompact
            ? 'gap-2 px-3 py-2 text-xs'
            : 'w-64 flex-col gap-4 px-7 py-6 text-sm',
        )}
      >
        {progress ? (
          <div className="w-full">
            <ProgressBar
              label={label}
              value={progress.done}
              max={progress.total}
            />
          </div>
        ) : (
          <LoaderCircle
            className={cn(
              'animate-spin text-content-primary motion-reduce:animate-none',
              isCompact ? 'size-4' : 'size-9',
            )}
            aria-hidden="true"
          />
        )}
        <span role="status">{label}</span>
        {onCancel && (
          <Button size="sm" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}
