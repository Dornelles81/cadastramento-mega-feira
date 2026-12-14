'use client'

import { useEffect } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useLocale } from 'next-intl'
import { isLocale, LOCALE_QUERY } from '../../i18n/config'
import { gravarCookieIdioma } from './cookie-idioma'

/**
 * `?lang=es` em qualquer URL: grava o cookie NEXT_LOCALE, tira o parâmetro da
 * barra de endereço e recarrega a página no idioma pedido.
 *
 * Por que no cliente e não no middleware: o middleware atual cobre só
 * `/admin/*` e é o gate de autenticação; ampliar o matcher dele para o site
 * inteiro mexeria na proteção do painel. Aqui não há esse risco.
 *
 * Só é montado com o i18n ligado, sempre dentro de <Suspense> (useSearchParams
 * fora de Suspense faria o Next servir HTML vazio).
 */
export default function IdiomaPelaUrl() {
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const atual = useLocale()
  const pedido = params?.get(LOCALE_QUERY) ?? null

  useEffect(() => {
    if (pedido === null) return
    const resto = new URLSearchParams(params?.toString() ?? '')
    resto.delete(LOCALE_QUERY)
    const limpa = pathname + (resto.size ? `?${resto}` : '') + window.location.hash

    if (isLocale(pedido) && pedido !== atual) {
      gravarCookieIdioma(pedido)
      router.replace(limpa)
      router.refresh()
    } else {
      // Já está no idioma pedido (ou valor inválido): só limpa a URL.
      router.replace(limpa)
    }
  }, [pedido, params, pathname, router, atual])

  return null
}
