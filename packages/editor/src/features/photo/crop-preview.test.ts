import { describe, expect, it } from 'vitest';
import { cropFromPreview, previewCrop } from './crop-preview';

describe('straightening preview', () => {
  const size = { width: 1200, height: 600 };
  const rect = { x: 0.3, y: 0.3, width: 0.4, height: 0.4 };

  it('keeps the frame centered when rotating the underlying photo', () => {
    const preview = previewCrop(rect, -30, size);
    expect(preview.rect).toEqual(rect);
    expect(preview.anchor.source).toEqual(preview.anchor.view);
  });

  it('converts a moved frame back to image coordinates at the same angle', () => {
    const { anchor } = previewCrop(rect, -30, size);
    const moved = { ...rect, x: rect.x + 0.1 };
    const source = cropFromPreview(moved, -30, size, anchor);

    expect(source.x).toBeCloseTo(rect.x + 0.1 * Math.cos(Math.PI / 6));
    expect(source.y).toBeCloseTo(rect.y + 0.1);
    const reopened = previewCrop(source, -30, size, anchor);
    expect(reopened.rect.x).toBeCloseTo(moved.x);
    expect(reopened.rect.y).toBeCloseTo(moved.y);
  });
});
