/** The browser preview has no file system, so settings are kept in local storage. */
const SETTINGS_KEY = 'x2-news-stand-settings';

export const readSettingsText = async (): Promise<string> => globalThis.localStorage.getItem(SETTINGS_KEY) ?? '';

export const writeSettingsText = async (text: string): Promise<void> => {
  globalThis.localStorage.setItem(SETTINGS_KEY, text);
};
