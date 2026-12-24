import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, NETWORK_ERROR } from '../api/errors';
import { en } from './en';
import { it, type Key } from './it';

export type Lang = 'it' | 'en';
export type { Key };

const dictionaries: Record<Lang, Record<Key, string>> = { it, en };
const STORAGE_KEY = 'biui-admin-lang';

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'it' || saved === 'en') return saved;
  } catch {
    // storage unavailable: the default is enough
  }
  return 'it';
}

export function translate(
  lang: Lang,
  key: Key,
  params?: Record<string, string | number>,
): string {
  const text = dictionaries[lang][key] ?? dictionaries.it[key];
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (_, name: string) =>
    name in params ? String(params[name]) : `{${name}}`,
  );
}

export function hasKey(key: string): key is Key {
  return key in it;
}

/** Text of a code of the backend; a code not known yet is shown as it is. */
export function codeLabel(t: I18n['t'], prefix: string, code: string): string {
  const key = `${prefix}.${code}`;
  return hasKey(key) ? t(key) : code;
}

/** One message for every error code the portal knows; never a generic one. */
export function errorText(
  lang: Lang,
  error: unknown,
  params?: Record<string, string | number>,
): string {
  if (error instanceof ApiError) {
    const key = `err.${error.code}`;
    if (hasKey(key)) {
      const minutes = error.retryAfterSeconds
        ? Math.max(1, Math.ceil(error.retryAfterSeconds / 60))
        : undefined;
      return translate(lang, key, { minutes: minutes ?? '', ...params });
    }
    if (error.code === NETWORK_ERROR) return translate(lang, 'err.NETWORK_ERROR');
    return translate(lang, 'err.UNMAPPED', { code: error.code, status: error.status });
  }
  return translate(lang, 'err.UNMAPPED', { code: 'CLIENT', status: 0 });
}

interface I18n {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: Key, params?: Record<string, string | number>) => string;
  error: (error: unknown) => string;
  date: (iso: string | null | undefined) => string;
}

const Context = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // not essential
    }
    document.documentElement.lang = next;
  }, []);

  const value = useMemo<I18n>(
    () => ({
      lang,
      setLang,
      t: (key, params) => translate(lang, key, params),
      error: (error) => errorText(lang, error),
      date: (iso) =>
        iso
          ? new Intl.DateTimeFormat(lang === 'it' ? 'it-IT' : 'en-GB', {
              dateStyle: 'short',
              timeStyle: 'short',
            }).format(new Date(iso))
          : '-',
    }),
    [lang, setLang],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(Context);
  if (!value) throw new Error('I18nProvider is missing');
  return value;
}
