import { useEffect, useLayoutEffect, useRef } from 'react';
import { platform } from '@/lib/platform';
import type { useFrameEdits } from './use-frame-edits';

type FrameEdits = ReturnType<typeof useFrameEdits>;

export function usePhotoHistoryCommands(
  historyDisabled: boolean,
  restoreHistory: FrameEdits['restoreHistory'],
  historyStatus: FrameEdits['historyStatus'],
) {
  const historyCommand = useRef({ historyDisabled, restoreHistory });
  useLayoutEffect(() => {
    historyCommand.current = { historyDisabled, restoreHistory };
  }, [historyDisabled, restoreHistory]);
  useEffect(() => {
    const run = (direction: 'undo' | 'redo') => {
      const command = historyCommand.current;
      if (!command.historyDisabled) command.restoreHistory(direction);
    };
    const allowsTextUndo = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement &&
          ![
            'number',
            'range',
            'color',
            'checkbox',
            'radio',
            'button',
            'file',
          ].includes(target.type)));
    const keydown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        !(event.metaKey || event.ctrlKey)
      )
        return;
      const key = event.key.toLowerCase();
      const direction =
        key === 'z'
          ? event.shiftKey
            ? 'redo'
            : 'undo'
          : key === 'y' && event.ctrlKey && !event.metaKey && !event.shiftKey
            ? 'redo'
            : null;
      if (
        !direction ||
        allowsTextUndo(event.target) ||
        (event.target instanceof Element && event.target.closest('dialog'))
      )
        return;
      event.preventDefault();
      run(direction);
    };
    window.addEventListener('keydown', keydown, true);
    const unsubscribe = platform().onHistoryCommand?.((direction) => {
      const target = document.activeElement;
      if (target?.closest('dialog')) return;
      if (allowsTextUndo(target)) document.execCommand(direction);
      else run(direction);
    });
    return () => {
      window.removeEventListener('keydown', keydown, true);
      unsubscribe?.();
    };
  }, []);
  const { canUndo, canRedo, undoLabel, redoLabel } = historyStatus;
  useEffect(() => {
    platform().updateHistoryMenu?.({
      canUndo: canUndo && !historyDisabled,
      canRedo: canRedo && !historyDisabled,
      undoLabel,
      redoLabel,
    });
  }, [canUndo, canRedo, undoLabel, redoLabel, historyDisabled]);
  return { canUndo, canRedo, undoLabel, redoLabel };
}
