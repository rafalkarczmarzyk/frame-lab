import type { NegativeAdjustments } from '../../../../core/src/color-negative';

type RenderRequest = { adjustments: NegativeAdjustments; draft: boolean };

/** Keep one render in flight and replace any queued work with the latest edit. */
export class PreviewRenderQueue {
  private desired: RenderRequest;
  private inFlight?: RenderRequest;
  private lastSent?: RenderRequest;

  private readonly fullResolution: boolean;

  constructor(adjustments: NegativeAdjustments, fullResolution: boolean) {
    this.fullResolution = fullResolution;
    this.desired = { adjustments, draft: false };
  }

  get adjustments() {
    return this.desired.adjustments;
  }

  update(adjustments: NegativeAdjustments, draft: boolean) {
    this.desired = { adjustments, draft };
  }

  next() {
    if (
      this.inFlight ||
      this.lastSent === this.desired ||
      (this.fullResolution && this.desired.draft)
    )
      return;
    this.inFlight = this.lastSent = this.desired;
    return this.inFlight;
  }

  complete() {
    const completed = this.inFlight;
    this.inFlight = undefined;
    // Intermediate drafts can keep the viewport responsive. An outdated final
    // render must never replace a newer edit or enter the preview cache.
    if (completed?.draft || completed === this.desired) return completed;
  }
}
