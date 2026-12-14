'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { LOCALES, type Locale } from '../../i18n/config'
import { gravarCookieIdioma } from './cookie-idioma'

/**
 * Seletor PT/ES do rodapé. Só é renderizado com o i18n ligado (o layout
 * decide). Grava o cookie NEXT_LOCALE e pede ao servidor a página de novo.
 */
export default function SeletorIdioma() {
  const atual = useLocale()
  const t = useTranslations('SeletorIdioma')
  const router = useRouter()
  const [pendente, startTransition] = useTransition()

  function trocar(l: Locale) {
    if (l === atual) return
    gravarCookieIdioma(l)
    startTransition(() => router.refresh())
  }

  return (
    <footer
      aria-label={t('label')}
      className="flex justify-center gap-1 py-3 text-xs"
      data-testid="seletor-idioma"
    >
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          title={t(l)}
          aria-pressed={l === atual}
          disabled={pendente}
          onClick={() => trocar(l)}
          className={
            'rounded px-2 py-1 font-medium uppercase transition-opacity ' +
            (l === atual ? 'bg-white/20 text-white' : 'text-white/60 hover:text-white')
          }
        >
          {l}
        </button>
      ))}
    </footer>
  )
}
