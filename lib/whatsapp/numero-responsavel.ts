/**
 * Número do RESPONSÁVEL DO STAND para abrir a conversa direto no wa.me.
 *
 * O telefone dele é texto livre, digitado pelo administrador ou vindo da
 * planilha, então aqui a regra é conservadora: na dúvida devolve null e o
 * chamador deixa a pessoa escolher o contato. Número errado é pior que isso.
 */
import { numeroWhatsAppEstrangeiro, prepararTelefone } from '../participants/telefone-internacional'

// DDDs válidos no Brasil — pega typos (ex.: "58" não existe) e manda pro fallback.
const DDDS_BR = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35,
  37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64,
  65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88,
  89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
])

/**
 * Brasileiro: 55 + DDD + 9 dígitos. Nunca adivinha dígito faltando, e decide por
 * COMPRIMENTO, nunca por prefixo — DDD 55 (noroeste do RS) NÃO é código de país.
 *   - 13 díg começando com 55 (55 + DDD + 9) → usa direto
 *   - 11 díg (DDD + 9)                        → prefixa 55
 *   - 10 díg (celular sem o 9, ou fixo), DDD inválido, ou qualquer outro tamanho → null
 */
function brasileiro(raw: string): string | null {
  const d = raw.replace(/\D/g, '')
  let out: string | null = null
  if (d.length === 13 && d.startsWith('55')) out = d
  else if (d.length === 11) out = '55' + d
  if (!out) return null
  return DDDS_BR.has(Number(out.slice(2, 4))) ? out : null
}

export function numeroDoResponsavel(raw?: string | null): string | null {
  if (!raw) return null
  // "+595 981 123456", "+595 (0981) 123-456", "+54 9 11 ...". Exige o "+" E a
  // forma de um número do país: "+54 99988-7766" é de Caxias do Sul e segue como
  // brasileiro. Sem o "+" só o 595 é reconhecido, e só com 12 dígitos: nenhum
  // número brasileiro desse tamanho começa com 595.
  const texto = /^\s*595\d{9}\s*$/.test(raw.replace(/[\s().-]/g, '')) ? `+${raw.trim()}` : raw
  const r = prepararTelefone(texto, true)
  const estrangeiro = r.ok ? numeroWhatsAppEstrangeiro(r.telefone) : null
  return estrangeiro ?? brasileiro(raw)
}
