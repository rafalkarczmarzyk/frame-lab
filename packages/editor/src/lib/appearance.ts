import {
  isAppTheme,
  migrateThemeName,
  type AppTheme,
} from '../../../core/src/appearance';

const storageKey = 'framelab.theme';

export function applyTheme(theme: AppTheme) {
  document.documentElement.dataset.theme = theme;
}

export function readBrowserTheme(): AppTheme {
  try {
    const value = migrateThemeName(localStorage.getItem(storageKey));
    if (isAppTheme(value)) return value;
  } catch {
    // The browser may block access to the profile storage.
  }
  return 'classic';
}

export function saveBrowserTheme(theme: AppTheme) {
  localStorage.setItem(storageKey, theme);
  applyTheme(theme);
}
