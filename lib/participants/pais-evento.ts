/**
 * PAÍS PADRÃO DO EVENTO (EventConfig.defaultCountry).
 *
 * Vazio = Brasil: CPF, telefone brasileiro, tudo como sempre foi. Com um país
 * desta tabela, o cadastro (público e por link de stand) abre no documento do
 * país, aceita outros documentos — CPF incluído — e o telefone ganha seletor de
 * código do país (lib/participants/telefone-internacional.ts).
 *
 * Para abrir outro país: uma linha aqui, o rótulo do documento em
 * messages/*.json (Internacional.documento) e as divisões do país em
 * lib/event/divisoes-pais.ts, que alimentam o painel.
 */
import type { TipoDocumento } from './documento'

export const PAISES_PADRAO = {
  PY: { documento: 'CI' as TipoDocumento, ddi: '595' as const, exemploDocumento: '1.234.567' },
  AR: { documento: 'DNI' as TipoDocumento, ddi: '54' as const, exemploDocumento: '30.123.456' }
}
export type PaisPadrao = keyof typeof PAISES_PADRAO

/** O código, se for um país configurado; `null` para vazio ou desconhecido (= Brasil). */
export function paisPadraoDe(valor?: string | null): PaisPadrao | null {
  return valor && Object.prototype.hasOwnProperty.call(PAISES_PADRAO, valor) ? (valor as PaisPadrao) : null
}
