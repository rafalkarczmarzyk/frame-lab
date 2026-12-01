import type { Page } from '@playwright/test';

export function checkPhotoWorkflow(page: Page, resize: () => Promise<unknown>): Promise<void>;
