'use client'

import { useMemo } from 'react'
import { useLocale } from 'next-intl'
import { criarFormatadorData, type FormatadorData } from './datas'

/** Formatador de datas no idioma ativo (Client Components). */
export function useFormatadorData(): FormatadorData {
  const locale = useLocale()
  return useMemo(() => criarFormatadorData(locale), [locale])
}
