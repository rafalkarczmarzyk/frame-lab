export const appThemes = ['emulsion', 'classic', 'light'] as const;
export type AppTheme = (typeof appThemes)[number];

export const defaultAppTheme: AppTheme = 'emulsion';

const themeLabels: Record<AppTheme, string> = {
  emulsion: 'Emulsion',
  classic: 'Dark',
  light: 'Light',
};

export const themeOptions = appThemes.map((value) => ({
  value,
  label: themeLabels[value],
}));

export function isAppTheme(value: unknown): value is AppTheme {
  return appThemes.some((theme) => theme === value);
}

export function migrateThemeName(value: unknown): unknown {
  return value === 'retro' ? 'emulsion' : value;
}
