/**
 * DDD 55 x código do país 55, no número que vai para o WhatsApp. Sem banco.
 *
 *   npx tsx scripts/test-whatsapp-ddd55.ts
 *
 * O DDD 55 (Ijuí, Santa Maria, Santa Rosa...) era lido como código do país, e o
 * número saía sem o 55 do Brasil. Compara com a regra de ANTES (4a92e89): só os
 * números de DDD 55 podem mudar.
 *
 * O número é calculado em dois lugares: o envio automático
 * (lib/whatsapp/evolution-client.ts), chamado aqui de verdade, e o botão "Enviar
 * via WhatsApp" do painel, cuja regra fica dentro da tela — por isso a expressão
 * é lida do próprio arquivo, para o teste não conferir uma cópia.
 */
import { readFileSync } from 'fs'
import { EvolutionClient } from '../lib/whatsapp/evolution-client'

let falhas = 0
const ok = (cond: boolean, nome: string, extra: unknown = '') => {
  if (!cond) falhas++
  console.log(`${cond ? 'OK  ' : 'FALHOU'} ${nome}${!cond && extra !== '' ? '  → ' + JSON.stringify(extra) : ''}`)
}
const digitos = (v: string) => v.replace(/\D/g, '')

// Regras de antes, copiadas do commit 4a92e89.
const botaoAntes = (v: string) => { const d = digitos(v); return d.startsWith('55') ? d : `55${d}` }
const envioAntes = (v: string) => {
  const d = digitos(v).replace(/^0/, '')
  return !d.startsWith('55') && d.length <= 11 ? '55' + d : d
}

const cliente = new EvolutionClient() as any
const envio = (v: string): string => cliente.formatPhone(v)

const tela = readFileSync('app/admin/eventos/[slug]/page.tsx', 'utf8')
const expressao = /const formattedPhone = ([^\n]+)/.exec(tela)?.[1]
if (!expressao) { console.error('Regra do botão não encontrada na tela: atualize este teste.'); process.exit(1) }
const regraDoBotao = new Function('phone', `return ${expressao}`) as (d: string) => string
const botao = (v: string) => regraDoBotao(digitos(v))

// DDD x (celular | fixo | celular sem o 9) x (sem 55 | com 55 | com +55 e máscara)
console.log('\nnúmero                      botão antes    → agora          envio antes    → agora')
for (const ddd of ['51', '54', '55', '11', '21']) {
  for (const [numero, formatado] of [['999887766', '99988-7766'], ['33334444', '3333-4444'], ['99887766', '9988-7766']]) {
    const certo = '55' + ddd + numero
    for (const v of [ddd + numero, `(${ddd}) ${formatado}`, certo, `+55 ${ddd} ${formatado}`]) {
      const [ba, bn, ea, en] = [botaoAntes(v), botao(v), envioAntes(v), envio(v)]
      const semPais = digitos(v).length <= 11
      const bom = bn === certo && en === certo && (ddd === '55' && semPais ? ba !== bn && ea !== en : ba === bn && ea === en)
      if (!bom) falhas++
      console.log(`${bom ? 'OK  ' : 'FALHOU'} ${v.padEnd(22)} ${ba.padEnd(14)} ${ba === bn ? '=' : '→'} ${bn.padEnd(14)} ${ea.padEnd(14)} ${ea === en ? '=' : '→'} ${en}`)
    }
  }
}

console.log('')
let mudaram = 0, indevidos: string[] = []
for (let i = 0; i < 20000; i++) {
  const n = 8 + (i % 7)
  const v = Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('')
  const caso = i % 4 ? v : '55' + v.slice(2)
  if (botao(caso) === botaoAntes(caso) && envio(caso) === envioAntes(caso)) continue
  mudaram++
  if (!/^0?55\d{0,9}$/.test(caso)) indevidos.push(caso)
}
ok(mudaram > 0 && indevidos.length === 0, `20.000 números aleatórios: ${mudaram} mudaram, todos de DDD 55`, indevidos.slice(0, 5))

console.log(falhas === 0 ? '\nTODOS PASSARAM' : `\n${falhas} FALHA(S)`)
process.exit(falhas === 0 ? 0 : 1)
