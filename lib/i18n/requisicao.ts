import type { NextApiRequest } from 'next'
import { createTranslator } from 'next-intl'
import { LOCALE_COOKIE, resolverLocale, type Locale } from '../../i18n/config'
import pt from '../../messages/pt.json'
import es from '../../messages/es.json'

const MENSAGENS: Record<Locale, any> = { pt, es }

/** Idioma de quem fez a chamada (cookie). Com o i18n desligado, sempre 'pt'. */
export function localeDaRequisicao(req: Pick<NextApiRequest, 'cookies'>): Locale {
  return resolverLocale(req.cookies?.[LOCALE_COOKIE])
}

/** Textos de messages/*.json para as rotas de API, que não têm o contexto do next-intl. */
export function tradutorServidor(locale: Locale, namespace: string): (chave: string, valores?: Record<string, string>) => string {
  return createTranslator({ locale, messages: MENSAGENS[locale], namespace, timeZone: 'America/Sao_Paulo' }) as any
}
