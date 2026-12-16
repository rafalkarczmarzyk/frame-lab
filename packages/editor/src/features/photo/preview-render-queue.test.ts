import { expect, it } from 'vitest';
import { defaultNegativeAdjustments as initial } from '../../../../core/src/color-negative';
import { PreviewRenderQueue } from './preview-render-queue';

it('coalesces slider requests and drops stale final renders', () => {
  const queue = new PreviewRenderQueue(initial, false);
  expect(queue.next()?.adjustments).toBe(initial);
  queue.update({ ...initial, exposure: 1 }, true);
  expect(queue.next()).toBeUndefined();
  expect(queue.complete()).toBeUndefined();

  const draft = queue.next();
  expect(draft?.draft).toBe(true);
  const latest = { ...initial, exposure: 2 };
  queue.update(latest, false);
  expect(queue.complete()).toBe(draft);
  expect(queue.next()).toEqual({ adjustments: latest, draft: false });
  expect(queue.complete()?.adjustments).toBe(latest);
  expect(queue.next()).toBeUndefined();
});

it('waits for the final edit when rendering full resolution', () => {
  const queue = new PreviewRenderQueue(initial, true);
  queue.update(initial, true);
  expect(queue.next()).toBeUndefined();
  queue.update(initial, false);
  expect(queue.next()?.draft).toBe(false);
});
