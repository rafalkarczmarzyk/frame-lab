import type { Locator, Page } from '@playwright/test';
import type { Buffer } from 'node:buffer';

export function checkPhotoWorkflow(
  page: Page,
  resize: () => Promise<unknown>,
  options?: { dispatchZoomKey?: boolean },
): Promise<void>;
export function prepareRawExport(page: Page): Promise<Locator>;
export function verifyRawTiff(bytes: Buffer): void;
