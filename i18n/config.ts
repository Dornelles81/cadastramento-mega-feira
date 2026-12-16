/**
 * Idiomas do sistema — configuração central.
 *
 * ── Interruptor: DEFAULT_LOCALE ─────────────────────────────────────────────
 * SEM a variável (produção hoje): o i18n fica DESLIGADO. O idioma é sempre
 * 'pt', nenhum cookie é lido, o seletor não aparece e as rotas que hoje são
 * estáticas continuam estáticas. Ler `cookies()` no layout raiz tornaria TODO o
 * site dinâmico; por isso a leitura só acontece com o interruptor ligado.
 *
 * COM a variável (ex.: preview do branch i18n-espanhol com DEFAULT_LOCALE=es):
 * o i18n liga. O idioma vem do cookie NEXT_LOCALE e, sem cookie, do valor de
 * DEFAULT_LOCALE. Valor inválido liga o i18n com padrão 'pt'.
 *
 * Para testar localmente em português com o seletor ativo: DEFAULT_LOCALE=pt.
 */

export const LOCALES = ['pt', 'es'] as const
export type Locale = (typeof LOCALES)[number]

export const LOCALE_PADRAO: Locale = 'pt'
export const LOCALE_COOKIE = 'NEXT_LOCALE'
export const LOCALE_QUERY = 'lang'

/** Valor do atributo <html lang>. 'pt-BR' é o que produção já serve hoje. */
export const HTML_LANG: Record<Locale, string> = { pt: 'pt-BR', es: 'es' }

/** Tag BCP 47 usada na formatação de datas e números. */
export const TAG_FORMATACAO: Record<Locale, string> = { pt: 'pt-BR', es: 'es-PY' }

type Env = Record<string, string | undefined>

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v)
}

/** O i18n só liga quando DEFAULT_LOCALE existe e não está vazia. */
export function i18nAtivo(env: Env = process.env): boolean {
  return !!env.DEFAULT_LOCALE?.trim()
}

/** Idioma usado quando não há cookie. Sem DEFAULT_LOCALE (ou inválida): 'pt'. */
export function localePadrao(env: Env = process.env): Locale {
  const v = env.DEFAULT_LOCALE?.trim().toLowerCase()
  return isLocale(v) ? v : LOCALE_PADRAO
}

/** Decide o idioma da requisição. Com o i18n desligado, o cookie é ignorado. */
export function resolverLocale(cookie: string | undefined, env: Env = process.env): Locale {
  if (!i18nAtivo(env)) return LOCALE_PADRAO
  return isLocale(cookie) ? cookie : localePadrao(env)
}

/** País padrão do evento → idioma das mensagens. País fora da lista = português. */
const IDIOMA_DO_PAIS: Record<string, Locale> = { PY: 'es', AR: 'es' }

/**
 * Idioma do que chega a quem NÃO está em tela nenhuma (e-mail, WhatsApp): o do
 * país padrão do evento (EventConfig.defaultCountry; vazio = português). Vale
 * mesmo quando o envio sai de um clique no painel: manda o idioma de quem
 * recebe, não o de quem clicou. Com o i18n desligado, sempre português.
 */
export function localeDoEvento(pais: string | null | undefined, env: Env = process.env): Locale {
  return (i18nAtivo(env) && pais && IDIOMA_DO_PAIS[pais]) || LOCALE_PADRAO
}
