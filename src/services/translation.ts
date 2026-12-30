import { splitSentences } from '@/src/domain/summarize';
import { translateWithBrowser } from '@/src/services/browserTranslator';
import TranslateText, { TranslateLanguage } from '@react-native-ml-kit/translate-text';

const GOOGLE_TRANSLATE_URL = 'https://translate.googleapis.com/translate_a/single';
const MY_MEMORY_TRANSLATE_URL = 'https://api.mymemory.translated.net/get';
const MAX_TRANSLATION_QUERY_LENGTH = 600;

/** A service that reports its limit is left alone for this long. */
const LIMIT_PAUSE_MS = 10 * 60 * 1000;
const pausedUntil = { google: 0, myMemory: 0 };
const isLimitStatus = (status: number): boolean => status === 429 || status === 403;

export { onBrowserTranslatorReady } from '@/src/services/browserTranslator';

export const isTranslationEnabled = (languageCode: string | undefined): boolean =>
  typeof languageCode === 'string' && languageCode.trim().length > 0;

const normalizeForTranslation = (text: string): string => {
  const compactText = text.replace(/\s+/g, ' ').trim();
  if (!compactText) {
    return compactText;
  }

  return compactText.slice(0, MAX_TRANSLATION_QUERY_LENGTH);
};

/** Translates long text in pieces of whole sentences, because providers accept short queries only. */
export const translateLongText = async (
  text: string,
  translate: (piece: string) => Promise<string>,
): Promise<string> => {
  const paragraphs: string[] = [];
  for (const paragraph of text.split('\n\n')) {
    const pieces: string[] = [];
    for (const sentence of splitSentences(paragraph)) {
      const last = pieces[pieces.length - 1];
      if (last !== undefined && last.length + sentence.length < MAX_TRANSLATION_QUERY_LENGTH) {
        pieces[pieces.length - 1] = `${last} ${sentence}`;
      } else {
        pieces.push(sentence);
      }
    }
    const translated: string[] = [];
    for (const piece of pieces) translated.push(await translate(piece));
    paragraphs.push(translated.join(' '));
  }
  return paragraphs.join('\n\n');
};

const normalizeLanguageCode = (targetLanguage: string): string => {
  const trimmed = targetLanguage.trim();
  if (!trimmed) {
    return trimmed;
  }

  return trimmed.replace('_', '-');
};

const NATIVE_LANGUAGE_MAP: Record<string, TranslateLanguage> = {
  af: TranslateLanguage.AFRIKAANS,
  ar: TranslateLanguage.ARABIC,
  be: TranslateLanguage.BELARUSIAN,
  bg: TranslateLanguage.BULGARIAN,
  bn: TranslateLanguage.BENGALI,
  ca: TranslateLanguage.CATALAN,
  cs: TranslateLanguage.CZECH,
  da: TranslateLanguage.DANISH,
  de: TranslateLanguage.GERMAN,
  el: TranslateLanguage.GREEK,
  en: TranslateLanguage.ENGLISH,
  es: TranslateLanguage.SPANISH,
  et: TranslateLanguage.ESTONIAN,
  fa: TranslateLanguage.PERSIAN,
  fil: TranslateLanguage.TAGALOG,
  fr: TranslateLanguage.FRENCH,
  gu: TranslateLanguage.GUJARATI,
  he: TranslateLanguage.HEBREW,
  hi: TranslateLanguage.HINDI,
  hr: TranslateLanguage.CROATIAN,
  hu: TranslateLanguage.HUNGARIAN,
  id: TranslateLanguage.INDONESIAN,
  it: TranslateLanguage.ITALIAN,
  ja: TranslateLanguage.JAPANESE,
  kn: TranslateLanguage.KANNADA,
  ko: TranslateLanguage.KOREAN,
  mr: TranslateLanguage.MARATHI,
  ms: TranslateLanguage.MALAY,
  nl: TranslateLanguage.DUTCH,
  pl: TranslateLanguage.POLISH,
  pt: TranslateLanguage.PORTUGUESE,
  ro: TranslateLanguage.ROMANIAN,
  ru: TranslateLanguage.RUSSIAN,
  sk: TranslateLanguage.SLOVAK,
  sl: TranslateLanguage.SLOVENIAN,
  sq: TranslateLanguage.ALBANIAN,
  sv: TranslateLanguage.SWEDISH,
  sw: TranslateLanguage.SWAHILI,
  ta: TranslateLanguage.TAMIL,
  te: TranslateLanguage.TELUGU,
  th: TranslateLanguage.THAI,
  tr: TranslateLanguage.TURKISH,
  uk: TranslateLanguage.UKRAINIAN,
  ur: TranslateLanguage.URDU,
  vi: TranslateLanguage.VIETNAMESE,
  zh: TranslateLanguage.CHINESE,
  'zh-cn': TranslateLanguage.CHINESE,
  'zh-tw': TranslateLanguage.CHINESE,
};

const mapToNativeTargetLanguage = (targetLanguage: string): TranslateLanguage | null => {
  const normalizedTarget = normalizeLanguageCode(targetLanguage).toLowerCase();
  const requested = normalizedTarget.replace(/_/g, '-');

  if (requested in NATIVE_LANGUAGE_MAP) {
    return NATIVE_LANGUAGE_MAP[requested];
  }

  const shortCode = requested.split('-')[0];
  return NATIVE_LANGUAGE_MAP[shortCode] ?? null;
};

const detectScriptLanguage = (text: string): TranslateLanguage | null => {
  const normalizedText = text.normalize('NFKC');

  if (/[\u0B80-\u0BFF]/.test(normalizedText)) {
    return TranslateLanguage.TAMIL;
  }

  if (/[\u0900-\u097F]/.test(normalizedText)) {
    return TranslateLanguage.HINDI;
  }

  if (/[\u0980-\u09FF]/.test(normalizedText)) {
    return TranslateLanguage.BENGALI;
  }

  if (/[\u0A80-\u0AFF]/.test(normalizedText)) {
    return TranslateLanguage.GUJARATI;
  }

  if (/[\u0C80-\u0CFF]/.test(normalizedText)) {
    return TranslateLanguage.KANNADA;
  }

  if (/[\u0600-\u06FF]/.test(normalizedText)) {
    return TranslateLanguage.ARABIC;
  }

  if (/[\u3040-\u30FF\u31F0-\u31FF]/.test(normalizedText)) {
    return TranslateLanguage.JAPANESE;
  }

  if (/[\u4E00-\u9FFF]/.test(normalizedText)) {
    return TranslateLanguage.CHINESE;
  }

  if (/[\uAC00-\uD7AF]/.test(normalizedText)) {
    return TranslateLanguage.KOREAN;
  }

  if (/[\u0400-\u04FF]/.test(normalizedText)) {
    return TranslateLanguage.RUSSIAN;
  }

  return null;
};

const detectSourceLanguage = (text: string): TranslateLanguage =>
  detectScriptLanguage(text) ?? TranslateLanguage.ENGLISH;

const isProviderWarningText = (value: string | null | undefined): boolean => {
  if (!value) {
    return true;
  }

  return /invalid source language|invalid target language|langpair=|query length limit exceeded|max allowed query|you used all available free translations|mymemory warning/i.test(value);
};

const warnTranslationFallback = (reason: string, targetLanguage: string, textLength: number): void => {
  console.warn(`[translation] ${reason} target=${targetLanguage} sourceLength=${textLength}`);
};

const toTranslatedString = (value: unknown): string | null => {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 && !isProviderWarningText(trimmed) ? trimmed : null;
  }

  if (value && typeof value === 'object') {
    const candidate = value as { text?: unknown; translatedText?: unknown; result?: unknown };
    const text = candidate.text ?? candidate.translatedText ?? candidate.result;
    if (typeof text === 'string') {
      const trimmed = text.trim();
      return trimmed.length > 0 && !isProviderWarningText(trimmed) ? trimmed : null;
    }
  }

  return null;
};

const translateWithNative = async (text: string, targetLanguage: string): Promise<string | null> => {
  const nativeTargetLanguage = mapToNativeTargetLanguage(targetLanguage);
  if (!nativeTargetLanguage) {
    return null;
  }

  // ML Kit has no Malayalam model, so skip the native step for Malayalam text.
  if (/[\u0D00-\u0D7F]/.test(text)) {
    return null;
  }

  try {
    const translated = await TranslateText.translate({
      text,
      sourceLanguage: detectSourceLanguage(text),
      targetLanguage: nativeTargetLanguage,
      downloadModelIfNeeded: true,
      requireWifi: false,
      requireCharging: false,
    });

    return toTranslatedString(translated);
  } catch (error) {
    warnTranslationFallback(`Native translation unavailable: ${error instanceof Error ? error.message : String(error)}`, targetLanguage, text.length);
    return null;
  }
};

/** MyMemory does not detect the source language, so it is taken from the script of the text. */
const detectSourceCode = (text: string): string => {
  const source = detectSourceLanguage(text);
  return Object.keys(NATIVE_LANGUAGE_MAP).find((code) => NATIVE_LANGUAGE_MAP[code] === source) ?? 'en';
};

const buildMyMemoryUrl = (text: string, targetLanguage: string): string => {
  const params = new URLSearchParams({
    q: text,
    langpair: `${detectSourceCode(text)}|${normalizeLanguageCode(targetLanguage)}`,
  });

  return `${MY_MEMORY_TRANSLATE_URL}?${params.toString()}`;
};

const buildGoogleTranslationUrl = (text: string, targetLanguage: string): string => {
  const params = new URLSearchParams({
    client: 'gtx',
    sl: 'auto',
    tl: normalizeLanguageCode(targetLanguage),
    dt: 't',
    ie: 'UTF-8',
    oe: 'UTF-8',
    q: text,
  });

  return `${GOOGLE_TRANSLATE_URL}?${params.toString()}`;
};

const parseGoogleTranslatedText = (payload: unknown): string | null => {
  if (!Array.isArray(payload) || !Array.isArray(payload[0])) {
    return null;
  }

  const translated = payload[0]
    .map((segment) => {
      if (Array.isArray(segment) && typeof segment[0] === 'string') {
        return segment[0];
      }
      return '';
    })
    .join('')
    .trim();

  return translated || null;
};

const translateWithGoogle = async (text: string, targetLanguage: string): Promise<string | null> => {
  if (Date.now() < pausedUntil.google) {
    return null;
  }

  try {
    const response = await fetch(buildGoogleTranslationUrl(text, targetLanguage), {
      headers: { Accept: 'application/json', 'User-Agent': 'X2NewsStand/1.0' },
    });

    if (!response.ok) {
      if (isLimitStatus(response.status)) pausedUntil.google = Date.now() + LIMIT_PAUSE_MS;
      return null;
    }

    const payload = (await response.json()) as unknown;
    const translatedText = parseGoogleTranslatedText(payload);
    return translatedText && !isProviderWarningText(translatedText) ? translatedText : null;
  } catch {
    return null;
  }
};

const translateWithMyMemory = async (text: string, targetLanguage: string): Promise<string | null> => {
  if (Date.now() < pausedUntil.myMemory) {
    return null;
  }

  try {
    const response = await fetch(buildMyMemoryUrl(text, targetLanguage), {
      headers: { Accept: 'application/json', 'User-Agent': 'X2NewsStand/1.0' },
    });

    if (!response.ok) {
      if (isLimitStatus(response.status)) pausedUntil.myMemory = Date.now() + LIMIT_PAUSE_MS;
      return null;
    }

    const payload = (await response.json()) as {
      responseStatus?: number | string;
      responseData?: { translatedText?: string };
    };
    // Errors arrive as HTTP 200 with the message in place of the translation.
    const message = payload.responseData?.translatedText ?? '';
    if (Number(payload.responseStatus) === 429 || /you used all available free translations/i.test(message)) {
      pausedUntil.myMemory = Date.now() + LIMIT_PAUSE_MS;
      return null;
    }
    if (Number(payload.responseStatus) !== 200) {
      return null;
    }

    const translatedText = payload.responseData?.translatedText?.trim();
    return translatedText && !isProviderWarningText(translatedText) ? translatedText : null;
  } catch {
    return null;
  }
};

/** The translation, the text itself when none is needed, or null when no translator could do it. */
export const translateText = async (text: string, targetLanguage: string): Promise<string | null> => {
  const cleanText = normalizeForTranslation(text ?? '');
  if (!cleanText || !isTranslationEnabled(targetLanguage)) {
    return text;
  }

  const normalizedTarget = normalizeLanguageCode(targetLanguage);
  if (!normalizedTarget) {
    return text;
  }

  // Already in the target language (detected by script): nothing to translate.
  const nativeTarget = mapToNativeTargetLanguage(normalizedTarget);
  if (nativeTarget && nativeTarget === detectScriptLanguage(cleanText)) {
    return text;
  }

  const nativeResult = await translateWithNative(cleanText, normalizedTarget);
  if (nativeResult) {
    return nativeResult;
  }

  const googleResult = await translateWithGoogle(cleanText, normalizedTarget);
  if (googleResult) {
    return googleResult;
  }

  const browserResult = await translateWithBrowser(cleanText, detectSourceCode(cleanText), normalizedTarget);
  if (browserResult) {
    return browserResult;
  }

  const myMemoryResult = await translateWithMyMemory(cleanText, normalizedTarget);
  if (myMemoryResult) {
    return myMemoryResult;
  }

  warnTranslationFallback('No translation result returned by providers', normalizedTarget, cleanText.length);
  return null;
};
