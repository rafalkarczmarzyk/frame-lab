import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { platform } from '@/lib/platform';
import type { HistoryStatus } from '../photo/history-controls';

export type RollHistoryStep = {
  label: string;
  undo(): void;
  redo(): void;
};

export function useRollHistory() {
  const entries = useRef<RollHistoryStep[]>([]);
  const cursor = useRef(0);
  const truncated = useRef(false);
  const [status, setStatus] = useState<HistoryStatus>({
    canUndo: false,
    canRedo: false,
    truncated: false,
  });

  function publish() {
    setStatus({
      canUndo: cursor.current > 0,
      canRedo: cursor.current < entries.current.length,
      undoLabel: entries.current[cursor.current - 1]?.label,
      redoLabel: entries.current[cursor.current]?.label,
      truncated: truncated.current,
    });
  }

  function trim(limit: number) {
    const start = Math.max(0, cursor.current - limit);
    if (entries.current.length > limit) truncated.current = true;
    entries.current = entries.current.slice(start, start + limit);
    cursor.current -= start;
    publish();
  }

  const updateLimit = useEffectEvent((limit: number) => trim(limit));
  useEffect(() => {
    const configuration = platform().configuration;
    return configuration?.subscribe(() => {
      updateLimit(configuration.current().historyLimit);
    });
  }, []);

  return {
    status,
    record(step: RollHistoryStep) {
      entries.current = [...entries.current.slice(0, cursor.current), step];
      cursor.current = entries.current.length;
      trim(platform().configuration?.current().historyLimit ?? 100);
    },
    restore(direction: 'undo' | 'redo') {
      const index = direction === 'undo' ? cursor.current - 1 : cursor.current;
      const step = entries.current[index];
      if (!step) return;
      step[direction]();
      cursor.current += direction === 'undo' ? -1 : 1;
      publish();
    },
    reset() {
      entries.current = [];
      cursor.current = 0;
      truncated.current = false;
      publish();
    },
  };
}
