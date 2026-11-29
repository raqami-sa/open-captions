import { createContext, useContext } from 'react'
import { makeTranslate, type Lang, type Translate } from './messages'

export interface I18n {
  lang: Lang
  setLang: (lang: Lang) => void
  t: Translate
}

export const I18nContext = createContext<I18n>({
  lang: 'en',
  setLang: () => undefined,
  t: makeTranslate('en'),
})

export const useI18n = () => useContext(I18nContext)
