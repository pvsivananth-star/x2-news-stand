import { useSyncExternalStore } from 'react';
import { getSettingsSnapshot, subscribeToSettings, type AppSettingsState } from '@/src/state/appSettings';

/** Current settings. The component re-renders when any of them changes. */
export const useAppSettings = (): AppSettingsState =>
  useSyncExternalStore(subscribeToSettings, getSettingsSnapshot, getSettingsSnapshot);
