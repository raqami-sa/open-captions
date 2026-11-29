import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { I18nContext } from './context'
import { LOCALES, detectLang, makeTranslate, rememberLang, type Lang } from './messages'

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(detectLang)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = LOCALES[lang].dir
    rememberLang(lang)
  }, [lang])

  const value = useMemo(() => ({ lang, setLang, t: makeTranslate(lang) }), [lang])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
