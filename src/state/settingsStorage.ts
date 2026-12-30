import * as FileSystem from 'expo-file-system';

const SETTINGS_FILE = `${FileSystem.documentDirectory ?? ''}x2-news-stand-settings.json`;

export const readSettingsText = (): Promise<string> => FileSystem.readAsStringAsync(SETTINGS_FILE);

export const writeSettingsText = (text: string): Promise<void> => FileSystem.writeAsStringAsync(SETTINGS_FILE, text);
