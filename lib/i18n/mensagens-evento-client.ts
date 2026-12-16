'use client'

import { useEffect, useMemo, useState } from 'react'
import { createTranslator, useLocale, useTranslations } from 'next-intl'
import { isLocale } from '../../i18n/config'

type Tradutor = (chave: string, valores?: Record<string, any>) => string

/**
 * Textos no idioma de quem vai RECEBER a mensagem, para os botões de WhatsApp do
 * painel. `idiomaDoEvento` vem da API (localeDoEvento). Quando é o mesmo da tela,
 * usa o que já está carregado; quando não é, busca o outro idioma ANTES do
 * clique — esperar dentro do clique faria o navegador bloquear a janela.
 */
export function useMensagensDoEvento(namespace: string, idiomaDoEvento?: string | null): Tradutor {
  const daTela = useTranslations(namespace) as unknown as Tradutor
  const localeDaTela = useLocale()
  const alvo = isLocale(idiomaDoEvento) ? idiomaDoEvento : localeDaTela
  const [outro, setOutro] = useState<{ locale: string; mensagens: any } | null>(null)

  useEffect(() => {
    if (alvo === localeDaTela) return
    let vivo = true
    const carga = alvo === 'es' ? import('../../messages/es.json') : import('../../messages/pt.json')
    carga
      .then((m) => { if (vivo) setOutro({ locale: alvo, mensagens: m.default }) })
      .catch((e) => console.error('Textos do idioma do evento não carregaram:', e))
    return () => { vivo = false }
  }, [alvo, localeDaTela])

  return useMemo(() => {
    if (alvo === localeDaTela || outro?.locale !== alvo) return daTela
    return createTranslator({
      locale: alvo, messages: outro.mensagens, namespace, timeZone: 'America/Sao_Paulo'
    }) as unknown as Tradutor
  }, [alvo, localeDaTela, outro, daTela, namespace])
}
