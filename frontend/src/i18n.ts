import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

export type Locale = 'zh' | 'en';

export interface I18nContextValue {
  locale: Locale;
  isZh: boolean;
  tr: (zh: string, en: string) => string;
}

let hostLocale: Locale | null = null;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

/** Synchronize the root HTML `lang` attribute with the active locale. */
export function syncDocumentLang(locale: Locale): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
  }
}

/** Parse a BCP-47 language tag (or short prefix) into `'zh' | 'en' | null`. */
export function parseLocaleTag(raw: string | null | undefined): Locale | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const normalized = raw.trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  if (normalized.startsWith('zh')) {
    return 'zh';
  }
  return 'en';
}

/**
 * Automatically detect the active UI locale in priority order:
 * 1. URL query parameter `?lang=...`
 * 2. MCP host context locale (`setHostLocale`)
 * 3. Browser/system navigator languages (defaulting non-Chinese systems to `'en'`)
 */
export function detectSystemLocale(): Locale {
  if (typeof window !== 'undefined') {
    try {
      const param = new URLSearchParams(window.location.search).get('lang');
      const fromQuery = parseLocaleTag(param);
      if (fromQuery !== null) {
        return fromQuery;
      }
    } catch {
      // Ignore inaccessible or malformed location search strings.
    }
  }

  if (hostLocale !== null) {
    return hostLocale;
  }

  if (typeof navigator !== 'undefined') {
    const primaryNav =
      Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages[0] || navigator.language
        : navigator.language;
    if (parseLocaleTag(primaryNav) === 'zh') {
      return 'zh';
    }
  }

  return 'en';
}

/** Return the currently active UI locale. */
export function getCurrentLocale(): Locale {
  return detectSystemLocale();
}

/** Update the MCP host-provided locale override and notify subscribers on change. */
export function setHostLocale(raw: string | null | undefined): void {
  const parsed = parseLocaleTag(raw);
  const changed = parsed !== hostLocale;
  hostLocale = parsed;
  if (changed) {
    notifyListeners();
  }
  syncDocumentLang(getCurrentLocale());
}

/** Reset the MCP host locale override (primarily for test isolation). */
export function resetHostLocale(): void {
  hostLocale = null;
  notifyListeners();
  syncDocumentLang(getCurrentLocale());
}

/** Subscribe to locale changes from host context updates or browser `languagechange` events. */
export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('languagechange', listener);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('languagechange', listener);
    }
  };
}

/** React hook returning the live detected locale and keeping `<html lang>` synchronized. */
export function useLocale(): Locale {
  const locale = useSyncExternalStore(subscribeLocale, getCurrentLocale, getCurrentLocale);
  useEffect(() => {
    syncDocumentLang(locale);
  }, [locale]);
  return locale;
}

/** Pick the Chinese or English string for the given (or current) locale. */
export function tr(zh: string, en: string, locale: Locale = getCurrentLocale()): string {
  return locale === 'zh' ? zh : en;
}

/** React hook providing reactive `{ locale, isZh, tr }` translation helpers. */
export function useI18n(): I18nContextValue {
  const locale = useLocale();
  const translate = useCallback(
    (zh: string, en: string) => (locale === 'zh' ? zh : en),
    [locale],
  );
  return useMemo(
    () => ({
      locale,
      isZh: locale === 'zh',
      tr: translate,
    }),
    [locale, translate],
  );
}
