/** The translator built into desktop Chrome and Edge. It runs on the computer and has no daily limit. */
interface BrowserTranslator {
  translate(text: string): Promise<string>;
}

interface LanguagePair {
  sourceLanguage: string;
  targetLanguage: string;
}

interface BrowserTranslatorFactory {
  availability(pair: LanguagePair): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  create(pair: LanguagePair): Promise<BrowserTranslator>;
}

const translators = new Map<string, Promise<BrowserTranslator>>();
const waitingForClick = new Map<string, LanguagePair>();
const readyListeners = new Set<() => void>();

const getFactory = (): BrowserTranslatorFactory | undefined =>
  (globalThis as { Translator?: BrowserTranslatorFactory }).Translator;

const createTranslator = (factory: BrowserTranslatorFactory, key: string, pair: LanguagePair): Promise<BrowserTranslator> => {
  const existing = translators.get(key);
  if (existing) return existing;
  const created = factory.create(pair);
  translators.set(key, created);
  created.catch(() => translators.delete(key));
  return created;
};

const startWaitingDownloads = (): void => {
  const factory = getFactory();
  const pairs = [...waitingForClick];
  waitingForClick.clear();
  if (!factory) return;
  for (const [key, pair] of pairs) {
    createTranslator(factory, key, pair).then(
      () => readyListeners.forEach((listener) => listener()),
      (error: unknown) => console.warn(`[translation] Browser translator could not start: ${String(error)}`),
    );
  }
};

/** Browsers allow the first language download only after a click, so the next click starts it. */
const downloadOnNextClick = (key: string, pair: LanguagePair): void => {
  if (waitingForClick.size === 0) {
    document.addEventListener('click', startWaitingDownloads, { once: true, capture: true });
  }
  waitingForClick.set(key, pair);
};

export const translateWithBrowser = async (
  text: string,
  sourceLanguage: string,
  targetLanguage: string,
): Promise<string | null> => {
  const factory = getFactory();
  if (!factory) return null;

  const pair: LanguagePair = { sourceLanguage, targetLanguage };
  const key = `${sourceLanguage}>${targetLanguage}`;
  try {
    if (!translators.has(key)) {
      const availability = await factory.availability(pair);
      if (availability === 'unavailable') return null;
      if (availability !== 'available' && !translators.has(key)) {
        downloadOnNextClick(key, pair);
        return null;
      }
    }
    const translator = await createTranslator(factory, key, pair);
    return (await translator.translate(text)).trim() || null;
  } catch {
    return null;
  }
};

/** Calls the listener once a language has been downloaded, so failed text can be tried again. */
export const onBrowserTranslatorReady = (listener: () => void): (() => void) => {
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
};
