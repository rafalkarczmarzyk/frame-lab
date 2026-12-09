import {
  defaultAppTheme,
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
  return defaultAppTheme;
}

export function saveBrowserTheme(theme: AppTheme) {
  try {
    localStorage.setItem(storageKey, theme);
  } catch {
    // The theme can still be applied for the current session.
  }
  applyTheme(theme);
}
