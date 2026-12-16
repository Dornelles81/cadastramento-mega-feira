/**
 * TELEFONE COM CÓDIGO DO PAÍS — só para evento com país padrão.
 *
 * O número BRASILEIRO não passa por aqui: continua em ./telefone, gravado em
 * dígitos e sem o 55. O estrangeiro é gravado "+" + código + número, sem
 * espaços ("+595981123456"). O "+" é o que separa os dois mundos na mesma
 * coluna, como o ":" faz com o documento.
 *
 * ⚠️ O "+" SOZINHO NÃO BASTA. Há linhas antigas do Brasil com "+" no banco (o
 * link de edição gravava sem normalizar), e 54 é também o DDD de Caxias do Sul:
 * "+54 99988-7766" é gaúcho, não argentino. Por isso só é estrangeiro o que
 * tem o "+", o código E a forma de um número daquele país.
 */
import { digitosDoTelefone, formatarTelefone, validarTelefone, type CodigoTelefone } from './telefone'

export const DDIS = ['595', '54', '55'] as const
export type Ddi = (typeof DDIS)[number]
export type DdiEstrangeiro = Exclude<Ddi, '55'>

const REGRAS: Record<DdiEstrangeiro, { forma: RegExp; exemplo: string; mensagem: string }> = {
  // Celular: 9 + 8 dígitos. Fixo: área (2 a 8...) + número, 8 ou 9 no total.
  '595': {
    forma: /^(9\d{8}|[2-8]\d{7,8})$/,
    exemplo: '981 123456',
    mensagem: 'Telefone do Paraguai (+595) inválido. Ex.: 981 123456'
  },
  // Área + número = 10 dígitos, começando em 1, 2 ou 3; celular leva 9 na frente.
  '54': {
    forma: /^9?[123]\d{9}$/,
    exemplo: '9 11 2345-6789',
    mensagem: 'Telefone da Argentina (+54) inválido. Informe área e número, sem 0 e sem 15. Ex.: 9 11 2345-6789'
  }
}

export const exemploDeTelefone = (ddi: DdiEstrangeiro): string => REGRAS[ddi].exemplo

/** Só os dígitos nacionais: tira o zero de discagem e o código do país repetido. */
function nacional(ddi: DdiEstrangeiro, texto?: string | null): string {
  const { forma } = REGRAS[ddi]
  const d = String(texto ?? '').replace(/\D/g, '').replace(/^0+/, '')
  if (!forma.test(d) && d.startsWith(ddi)) {
    const semPais = d.slice(ddi.length).replace(/^0+/, '')
    if (forma.test(semPais)) return semPais
  }
  return d
}

export const telefoneEstrangeiroValido = (ddi: DdiEstrangeiro, texto?: string | null): boolean =>
  REGRAS[ddi].forma.test(nacional(ddi, texto))

/** O que o formulário envia. Brasileiro segue exatamente como foi digitado. */
export function montarTelefone(ddi: Ddi, texto?: string | null): string {
  const t = String(texto ?? '')
  if (ddi === '55' || !t.trim()) return t
  return `+${ddi}${nacional(ddi, t)}`
}

/** Lê um telefone GRAVADO. `null` = brasileiro (ou vazio): use ./telefone. */
export function lerTelefoneEstrangeiro(valor?: string | null): { ddi: DdiEstrangeiro; numero: string } | null {
  const v = String(valor ?? '').trim()
  if (!v.startsWith('+')) return null
  const d = v.replace(/\D/g, '')
  for (const ddi of ['595', '54'] as const) {
    if (!d.startsWith(ddi)) continue
    const numero = d.slice(ddi.length)
    if (REGRAS[ddi].forma.test(numero)) return { ddi, numero }
  }
  return null
}

/** Para exibir: "+595 981123456", ou a máscara brasileira de sempre. */
export function exibirTelefone(valor?: string | null): string {
  const e = lerTelefoneEstrangeiro(valor)
  return e ? `+${e.ddi} ${e.numero}` : formatarTelefone(valor)
}

/**
 * Número para wa.me e para a Evolution quando o telefone é estrangeiro; `null`
 * quando não é, e aí cada chamador segue com a regra brasileira que já tinha.
 *
 * Argentina: o WhatsApp exige o 9 entre o código do país e a área, e muita
 * gente informa o número sem ele. Entra só aqui; o gravado não é alterado.
 */
export function numeroWhatsAppEstrangeiro(valor?: string | null): string | null {
  const e = lerTelefoneEstrangeiro(valor)
  if (!e) return null
  return e.ddi === '54' && !e.numero.startsWith('9') ? `549${e.numero}` : `${e.ddi}${e.numero}`
}

/** `codigo` das respostas da API, traduzido pela tela (messages/*.json, ErrosApi). */
const CODIGO_BR: Record<CodigoTelefone, string> = {
  padrao: 'telefonePadrao',
  incompleto: 'telefoneIncompleto',
  digitosDemais: 'telefoneDigitosDemais',
  dddInvalido: 'telefoneDddInvalido',
  celularSem9: 'telefoneCelularSem9',
  faltaDigito: 'telefoneFaltaDigito'
}
const CODIGO_EXTERIOR: Record<DdiEstrangeiro, string> = { '595': 'telefoneParaguai', '54': 'telefoneArgentina' }

/**
 * Validação + normalização do SERVIDOR, igual nos três caminhos de escrita
 * (página pública, link de stand e edição). Vazio passa, como sempre.
 * Com `aceitaExterior` falso é a regra brasileira pura, sem nenhuma diferença.
 */
export function prepararTelefone(
  valor: string | null | undefined,
  aceitaExterior: boolean
): { ok: true; telefone: string } | { ok: false; mensagem: string; codigo: string } {
  if (aceitaExterior) {
    const m = /^\s*\+\s*(595|54)/.exec(String(valor ?? ''))
    if (m) {
      const ddi = m[1] as DdiEstrangeiro
      const resto = String(valor).slice(m[0].length)
      return telefoneEstrangeiroValido(ddi, resto)
        ? { ok: true, telefone: montarTelefone(ddi, resto) }
        : { ok: false, mensagem: REGRAS[ddi].mensagem, codigo: CODIGO_EXTERIOR[ddi] }
    }
  }
  const digitos = digitosDoTelefone(valor)
  if (!digitos) return { ok: true, telefone: digitos }
  const br = validarTelefone(valor)
  return br.ok
    ? { ok: true, telefone: digitos }
    : { ok: false, mensagem: br.mensagem, codigo: CODIGO_BR[br.codigo] }
}
