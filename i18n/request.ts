import { getRequestConfig } from 'next-intl/server'
import { cookies } from 'next/headers'
import { i18nAtivo, LOCALE_COOKIE, resolverLocale } from './config'

/**
 * Configuração por requisição do next-intl (modo SEM prefixo na URL).
 *
 * `cookies()` só é chamado com o i18n ligado (ver i18n/config.ts): chamar
 * sempre tornaria dinâmicas as rotas que hoje são pré-renderizadas.
 */
export default getRequestConfig(async () => {
  const cookie = i18nAtivo() ? (await cookies()).get(LOCALE_COOKIE)?.value : undefined
  const locale = resolverLocale(cookie)

  return {
    locale,
    // Fuso fixo: sem ele o next-intl avisa (e servidor e navegador podem
    // divergir). É o fuso que o sistema já assume hoje.
    timeZone: 'America/Sao_Paulo',
    messages: (await import(`../messages/${locale}.json`)).default
  }
})
