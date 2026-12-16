'use client'

import { useCallback } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { LOCALE_PADRAO } from '../../i18n/config'
import { formatRelease } from '../stand-access/occupancy'

/**
 * Traduz a resposta da API pelo CÓDIGO (`codigo` + `parametros`), nunca pelo texto.
 *
 *   const erroApi = useErroApi()
 *   alert(erroApi(corpo, corpo.message || t('erro')))
 *
 * O segundo argumento é o texto de sempre. Em português ele sai sem mudança: a
 * mensagem da API continua sendo a fonte. Nos outros idiomas vale a tradução do
 * código; resposta sem código, ou com código desconhecido, cai no mesmo texto.
 *
 * 'ErrosApi' vai em todas as telas; 'AdminErrosApi', só nas do painel.
 */
export function useErroApi(area: 'ErrosApi' | 'AdminErrosApi' = 'ErrosApi') {
  const t = useTranslations(area) as any
  const locale = useLocale()
  return useCallback((corpo: any, textoPt: string): string => {
    const codigo = corpo?.codigo
    if (locale === LOCALE_PADRAO || typeof codigo !== 'string' || !t.has(codigo)) return textoPt
    const valores: Record<string, string> = {}
    for (const [k, v] of Object.entries(corpo.parametros ?? {})) {
      // `quando` viaja como data ISO: o texto da hora muda com o idioma.
      valores[k] = k === 'quando' ? formatRelease(new Date(String(v)), locale) : String(v)
    }
    return t(codigo, valores)
  }, [t, locale])
}
