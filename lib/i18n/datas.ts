/**
 * Formatação de datas no idioma ativo — substitui o `'pt-BR'` fixo.
 *
 * Funções PURAS (recebem o locale): servem no servidor, no cliente e em teste.
 * Para pegar o locale ativo automaticamente:
 *   - Server Component: `const fmt = await getFormatadorData()`  (lib/i18n/datas-server)
 *   - Client Component: `const fmt = useFormatadorData()`        (lib/i18n/datas-client)
 *
 * Com o i18n desligado (produção sem DEFAULT_LOCALE) o locale é sempre 'pt' e a
 * saída é idêntica a `toLocaleDateString('pt-BR', ...)` de hoje.
 */
import { isLocale, LOCALE_PADRAO, TAG_FORMATACAO, type Locale } from '../../i18n/config'

type Entrada = Date | string | number | null | undefined

function tag(locale: string | undefined): string {
  return TAG_FORMATACAO[isLocale(locale) ? locale : LOCALE_PADRAO]
}

function paraData(v: Entrada): Date | null {
  if (v === null || v === undefined || v === '') return null
  const d = v instanceof Date ? v : new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Equivale a `toLocaleDateString(<tag do locale>, opcoes)`. Inválido/vazio → ''. */
export function formatarData(v: Entrada, locale: Locale | string | undefined, opcoes?: Intl.DateTimeFormatOptions): string {
  const d = paraData(v)
  return d ? d.toLocaleDateString(tag(locale), opcoes) : ''
}

/** Equivale a `toLocaleString(<tag do locale>, opcoes)`. Inválido/vazio → ''. */
export function formatarDataHora(v: Entrada, locale: Locale | string | undefined, opcoes?: Intl.DateTimeFormatOptions): string {
  const d = paraData(v)
  return d ? d.toLocaleString(tag(locale), opcoes) : ''
}

/** Equivale a `toLocaleTimeString(<tag do locale>, opcoes)`. Inválido/vazio → ''. */
export function formatarHora(v: Entrada, locale: Locale | string | undefined, opcoes?: Intl.DateTimeFormatOptions): string {
  const d = paraData(v)
  return d ? d.toLocaleTimeString(tag(locale), opcoes) : ''
}

export interface FormatadorData {
  locale: string
  data: (v: Entrada, opcoes?: Intl.DateTimeFormatOptions) => string
  dataHora: (v: Entrada, opcoes?: Intl.DateTimeFormatOptions) => string
  hora: (v: Entrada, opcoes?: Intl.DateTimeFormatOptions) => string
}

export function criarFormatadorData(locale: string): FormatadorData {
  return {
    locale,
    data: (v, o) => formatarData(v, locale, o),
    dataHora: (v, o) => formatarDataHora(v, locale, o),
    hora: (v, o) => formatarHora(v, locale, o)
  }
}
