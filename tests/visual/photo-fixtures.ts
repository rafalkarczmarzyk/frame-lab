import type { Page } from '@playwright/test';

export const chooser = (page: Page) => page.getByLabel('Choose photos');
export const preview = (page: Page, name: string) =>
  page.getByRole('img', { name: `Photo preview: ${name}`, exact: true });
