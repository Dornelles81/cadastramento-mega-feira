/**
 * Texto do badge de removido — puro, sem Prisma, seguro para componente client.
 *
 * Vive separado de removal-badge.ts de propósito: aquele importa o Prisma para
 * ler o ator no audit log (servidor); importá-lo de uma página 'use client'
 * arrastaria o Prisma para o bundle do navegador.
 */

import type { FormatadorData } from '../i18n/datas'

export interface RemocaoBadge {
  at: string | null
  by: string | null
}

/** Telas traduzidas passam o tradutor delas; sem ele, sai em português. */
export interface IdiomaRemocao {
  t: (chave: string, valores?: Record<string, string>) => string
  fmt: Pick<FormatadorData, 'data'>
}

/** "Excluído pelo gestor em 17/08 por fulano@..." — a causa do CPF bloqueado. */
export function textoRemocao(removal?: RemocaoBadge | null, idioma?: IdiomaRemocao): string {
  const dia = { day: '2-digit', month: '2-digit' } as const
  const quando = removal?.at
    ? idioma ? idioma.fmt.data(removal.at, dia) : new Date(removal.at).toLocaleDateString('pt-BR', dia)
    : null
  if (idioma) {
    const quem = removal?.by || idioma.t('remocao.responsavel')
    return quando ? idioma.t('remocao.em', { quando, quem }) : idioma.t('remocao.semData', { quem })
  }
  const quem = removal?.by || 'responsável do stand'
  return `Excluído pelo gestor${quando ? ` em ${quando}` : ''} por ${quem}`
}
