/**
 * País padrão do evento: documento e telefone. Sem banco, sem rede.
 *
 *   npx tsx scripts/test-pais-evento.ts
 *
 * 1. País vazio = código do main ANTES desta mudança (commit fixo), entrada por
 *    entrada: telefone gravado, mensagem de erro e número do envio automático.
 * 2. Telefones +595 e +54.
 * 3. Identidade: CPF, Cédula, e a mesma Cédula escrita de jeitos diferentes.
 *
 * O caminho completo (API + banco) está em scripts/demo/test-pais-evento.ts.
 */
import { execSync } from 'child_process'
import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { pathToFileURL } from 'url'
import {
  exibirTelefone, lerTelefoneEstrangeiro, montarTelefone, numeroWhatsAppEstrangeiro, prepararTelefone
} from '../lib/participants/telefone-internacional'
import { eventoAceitaDocumentoEstrangeiro, isValidCPF, resolverIdentidade } from '../lib/participants/documento'
import { paisPadraoDe } from '../lib/participants/pais-evento'
import { EvolutionClient } from '../lib/whatsapp/evolution-client'

const BASE_ANTES = '4a92e89'
// Envio automático: a base é o main já com a correção do DDD 55 (PR #1), que
// mudou de propósito o número desses DDDs. Ver scripts/test-whatsapp-ddd55.ts.
const BASE_ENVIO = '4741ff5'
let falhas = 0
const ok = (cond: boolean, nome: string, extra: unknown = '') => {
  if (!cond) falhas++
  console.log(`${cond ? 'OK  ' : 'FALHOU'} ${nome}${!cond && extra !== '' ? '  → ' + JSON.stringify(extra) : ''}`)
}
const dir = mkdtempSync(join(tmpdir(), 'pais-antes-'))
async function deAntes(arquivo: string, base = BASE_ANTES) {
  const destino = join(dir, arquivo.replace(/\//g, '_'))
  writeFileSync(destino, execSync(`git show "${base}:${arquivo}"`, { encoding: 'utf8' }))
  return import(pathToFileURL(destino).href)
}

// Formatos que existem em produção ou que as pessoas digitam, com o "+54" de
// Caxias do Sul (DDD, não Argentina) e números estrangeiros em evento do Brasil.
const TELEFONES: (string | null | undefined)[] = [
  '(51) 99988-7766', '51999887766', '5199887766', '(55) 3333-4444', '5533334444', '+55 51 99988-7766',
  '5551999887766', '055 51 99988-7766', '+54 99988-7766', '54999887766', '(54) 3222-1100', '+54 3222-1100',
  '+51 99988-7766', '55999887766', '+55 55 99988-7766', '559998877661', '999887766', '(50) 99999-9999',
  '+595 981 123456', '0981 123456', '+54 9 11 2345-6789', '11 2345-6789', '', null, undefined, 'abc', '123'
]
for (let i = 0; i < 3000; i++) {
  const n = 8 + Math.floor(Math.random() * 6)
  TELEFONES.push((i % 3 ? '' : '+') + Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join(''))
}

async function main() {
  console.log(`\n── 1. país vazio = ${BASE_ANTES}`)
  const tel = await deAntes('lib/participants/telefone.ts')
  const antes = (v: any) => {
    const erro = tel.erroDeTelefoneOpcional(v)
    return erro ? { ok: false, mensagem: erro } : { ok: true, telefone: tel.digitosDoTelefone(v) }
  }
  // `codigo` é novo (a tela traduz por ele); gravado e mensagem não podem mudar.
  const agora = (v: any) => ({ ...prepararTelefone(v, false), codigo: undefined })
  const difTel = TELEFONES.filter((v) => JSON.stringify(agora(v)) !== JSON.stringify(antes(v)))
  ok(difTel.length === 0, `telefone gravado e mensagem: ${TELEFONES.length} entradas iguais`, difTel.slice(0, 5))

  const evoAntes = new (await deAntes('lib/whatsapp/evolution-client.ts', BASE_ENVIO)).EvolutionClient() as any
  const evoAgora = new EvolutionClient() as any
  const brasileiros = TELEFONES.filter((v): v is string => !!v && !lerTelefoneEstrangeiro(v))
  ok(brasileiros.every((v) => evoAgora.formatPhone(v) === evoAntes.formatPhone(v)),
    `envio automático: ${brasileiros.length} números brasileiros iguais`)
  ok(brasileiros.every((v) => numeroWhatsAppEstrangeiro(v) === null && exibirTelefone(v) === tel.formatarTelefone(v)),
    'links do painel: regra estrangeira não toca número brasileiro')
  ok(lerTelefoneEstrangeiro('+54 99988-7766') === null, '"+54 99988-7766" (DDD de Caxias) não vira Argentina')
  ok(lerTelefoneEstrangeiro('595981123456') === null, 'sem "+" nunca é estrangeiro')
  ok(paisPadraoDe(null) === null && paisPadraoDe('') === null && paisPadraoDe('XX') === null && paisPadraoDe('toString') === null,
    'vazio ou desconhecido = Brasil')
  ok(!eventoAceitaDocumentoEstrangeiro(null) && !eventoAceitaDocumentoEstrangeiro({ allowForeignDocument: false, defaultCountry: null }),
    'evento vazio não aceita documento estrangeiro')

  console.log('\n── 2. telefones +595 e +54')
  const casos: [string, string | null, string | null][] = [
    // enviado, gravado (null = recusa), número do WhatsApp
    ['+595 981 123456', '+595981123456', '595981123456'],
    ['+5950981123456', '+595981123456', '595981123456'],
    ['+595595981123456', '+595981123456', '595981123456'],
    ['+595 21 441000', '+59521441000', '59521441000'],
    ['+595 98112345', null, null],
    ['+595 9811234567', null, null],
    ['+54 9 11 2345-6789', '+5491123456789', '5491123456789'],
    ['+54 11 2345-6789', '+541123456789', '5491123456789'],
    ['+54 011 2345-6789', '+541123456789', '5491123456789'],
    ['+54 11 15 2345-6789', null, null],
    ['+54 99988-7766', null, null],
    ['(51) 99988-7766', '51999887766', null],
    ['+55 51 99988-7766', '51999887766', null]
  ]
  for (const [entrada, gravado, zap] of casos) {
    const r = prepararTelefone(entrada, true)
    const g = r.ok ? r.telefone : null
    ok(g === gravado && (!g || numeroWhatsAppEstrangeiro(g) === zap), `${entrada} → ${gravado ?? 'recusado'}`, r)
    if (g && zap) ok(evoAgora.formatPhone(g) === zap, `   envio automático → ${zap}`, evoAgora.formatPhone(g))
  }
  ok(montarTelefone('595', '0981 123-456') === '+595981123456', 'formulário monta +595')
  ok(montarTelefone('55', '(51) 99988-7766') === '(51) 99988-7766', 'formulário não toca no brasileiro')
  ok(montarTelefone('595', '') === '', 'vazio continua vazio')

  console.log('\n── 3. identidade')
  ok(isValidCPF('529.982.247-25'), 'CPF de exemplo é válido')
  const cpf = resolverIdentidade({ cpf: '529.982.247-25' }, true)
  ok(cpf.ok && cpf.identidade === '52998224725' && cpf.documentType === null && cpf.documentCountry === null, 'CPF: só dígitos, sem tipo', cpf)
  const ids = ['1.234.567', '1234567', ' 1 234 567 '].map((n) => resolverIdentidade({ cpf: n, documentType: 'ci', documentCountry: 'py' }, true))
  ok(ids.every((r) => r.ok && r.identidade === 'CI-PY:1234567'), 'mesma Cédula com e sem pontos → CI-PY:1234567', ids)
  const recusa = resolverIdentidade({ cpf: '1234567', documentType: 'CI', documentCountry: 'PY' }, false)
  ok(!recusa.ok && recusa.message === 'Este evento aceita apenas cadastro com CPF.', 'evento do Brasil recusa Cédula')
  ok(!resolverIdentidade({ cpf: '1234567' }, true).ok, 'número sem tipo é tratado como CPF (recusado)')
  ok(!resolverIdentidade({ cpf: '1234567', documentType: 'CI', documentCountry: 'ZZ' }, true).ok, 'país inexistente recusado')

  console.log(falhas === 0 ? '\nTODOS PASSARAM' : `\n${falhas} FALHA(S)`)
  process.exit(falhas === 0 ? 0 : 1)
}
main().catch((e) => { console.error(e); process.exit(1) })
