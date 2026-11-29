import ar from './ar.json'
import en from './en.json'

export type MessageKey = keyof typeof en

/**
 * To add a language: copy `en.json` to `<code>.json`, translate the values, import it here
 * and add one line to LOCALES. TypeScript fails the build if any key is missing.
 */
export const LOCALES = {
  en: { name: 'English', dir: 'ltr', messages: en as Record<MessageKey, string> },
  ar: { name: 'العربية', dir: 'rtl', messages: ar satisfies Record<MessageKey, string> },
} as const

export type Lang = keyof typeof LOCALES

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string

export function makeTranslate(lang: Lang): Translate {
  const messages: Record<string, string> = LOCALES[lang].messages
  return (key, vars) => {
    const template = messages[key] ?? key
    return vars
      ? template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))
      : template
  }
}

const STORAGE_KEY = 'open-captions:lang'

export function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && saved in LOCALES) return saved as Lang
  } catch {
    /* ignore */
  }
  const browser = typeof navigator === 'undefined' ? '' : navigator.language.toLowerCase()
  return browser.startsWith('ar') ? 'ar' : 'en'
}

export function rememberLang(lang: Lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang)
  } catch {
    /* ignore */
  }
}
