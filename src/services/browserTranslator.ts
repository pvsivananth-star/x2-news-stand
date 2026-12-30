/** Phones translate on the device through ML Kit, so there is no browser translator here. */
export const translateWithBrowser = async (
  _text: string,
  _sourceLanguage: string,
  _targetLanguage: string,
): Promise<string | null> => null;

export const onBrowserTranslatorReady = (_listener: () => void): (() => void) => () => undefined;
