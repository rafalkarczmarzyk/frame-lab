import { useSyncExternalStore } from 'react';
import { platform } from '@/lib/platform';
import type { DesktopConfig } from '../../../core/src/desktop-config';

const noSubscription = () => () => {};

export function useConfigurationValue<Key extends keyof DesktopConfig>(
  key: Key,
  fallback: DesktopConfig[Key],
): DesktopConfig[Key] {
  const configuration = platform().configuration;
  return useSyncExternalStore(
    configuration?.subscribe ?? noSubscription,
    () => configuration?.current()[key] ?? fallback,
  );
}
