/**
 * Etapa 3 do i18n (link do stand) — o que NÃO pode mudar em pt e o que o es tem
 * de garantir. Sem banco, sem rede.
 *
 *   npx tsx scripts/test-i18n-stand.ts
 *
 * 1. Cada texto pt existe, letra por letra, no código de ANTES (BASE_ANTES).
 * 2. Mensagens de WhatsApp em pt = as funções de antes, executadas.
 * 3. Plurais e datas: pt = a conta que a tela fazia.
 * 4. pt e es com as mesmas chaves, variáveis e tags; es sem português e sem lei.
 * 5. O aviso de segurança do link de gestão está em todos os lugares do es.
 */
import { execSync } from 'child_process'
import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { pathToFileURL } from 'url'
import { createTranslator } from 'next-intl'
import pt from '../messages/pt.json'
import es from '../messages/es.json'
import { formatDay, formatRelease } from '../lib/stand-access/occupancy'

// Commit FIXO: o main com o PR #2 (ajuda e retirados corrigidos), sem a tradução destas telas.
const BASE_ANTES = '61e96c1'
const NAMESPACES = ['Stand', 'StandAcoes', 'StandAjuda', 'StandCadastro', 'StandLinks'] as const

let falhas = 0
const ok = (cond: boolean, nome: string, extra: unknown = '') => {
  if (!cond) falhas++
  console.log(`${cond ? 'OK  ' : 'FALHOU'} ${nome}${!cond && extra !== '' ? '  → ' + JSON.stringify(extra, null, 1) : ''}`)
}
const deAntes = (f: string) => execSync(`git show "${BASE_ANTES}:${f}"`, { encoding: 'utf8', maxBuffer: 20e6 }).replace(/\r\n/g, '\n')

function folhas(obj: any, prefixo = ''): Array<[string, string]> {
  return Object.entries(obj).flatMap(([k, v]) => {
    const chave = prefixo ? `${prefixo}.${k}` : k
    return typeof v === 'string' ? [[chave, v] as [string, string]] : folhas(v, chave)
  })
}
const todas = (m: any) => NAMESPACES.flatMap((ns) => folhas(m[ns], ns))
const traduz = (locale: string, messages: any) => createTranslator({ locale, messages, timeZone: 'America/Sao_Paulo' }) as any
const tpt = traduz('pt', pt)
const tes = traduz('es', es)

async function main() {
  // ── 1 ──────────────────────────────────────────────────────────────────────
  console.log(`\n── 1. pt = texto de antes (${BASE_ANTES})`)
  const fonte = [
    'app/stand/[token]/page.tsx', 'app/stand/[token]/not-found.tsx', 'app/stand/[token]/ajuda/page.tsx',
    'app/stand/[token]/cadastro/page.tsx', 'components/stand/StandCadastroFlow.tsx',
    'components/stand/AprovarCredenciadoButton.tsx', 'components/stand/FotoCredenciado.tsx',
    'components/stand/ReativarCredenciadoButton.tsx', 'components/stand/RemoveCredenciadoButton.tsx',
    'components/admin/StandLinksCell.tsx',
    // textos que a tela mostrava vindos da resposta da API
    'pages/api/stand-approval.ts', 'pages/api/stand-removal.ts'
  ].map(deAntes).join('\n')
    .replace(/['`]\s*\+\s*\n\s*['`]/g, '') // 'a ' + 'b' em linhas diferentes
    .replace(/\{' '\}/g, ' ')
    .replace(/\{resetLabel\}/g, '{hora}h') // o "h" era montado fora do texto
    .replace(/\\n/g, '\n')
    .replace(/\s+/g, ' ')
  const CONFERIDAS_ADIANTE = /^StandLinks\.wa\.|plural/
  const pedacos = (msg: string) =>
    msg.split(/\{[^}]*\}|<\/?[a-z]+>|\n/).map((p) => p.trim().replace(/\s+/g, ' ')).filter((p) => p.length >= 3)
  let conferidos = 0
  const ausentes: string[] = []
  for (const [chave, valor] of todas(pt)) {
    if (CONFERIDAS_ADIANTE.test(chave) || CONFERIDAS_ADIANTE.test(valor)) continue
    for (const p of pedacos(valor)) { conferidos++; if (!fonte.includes(p)) ausentes.push(`${chave}: "${p}"`) }
  }
  ok(ausentes.length === 0, `${conferidos} trechos pt encontrados no código de antes`, ausentes)

  // ── 2 ──────────────────────────────────────────────────────────────────────
  console.log('\n── 2. WhatsApp em pt = funções de antes')
  const recorte = (src: string, fim = '// DDDs válidos') => src.slice(src.indexOf('const WA_EMOJI'), src.indexOf(fim))
  const dir = mkdtempSync(join(tmpdir(), 'stand-antes-'))
  const importa = async (nome: string, codigo: string) => {
    writeFileSync(join(dir, nome), codigo + '\nexport { waTextGestao, waTextCadastro, WA_EMOJI }\n')
    return import(pathToFileURL(join(dir, nome)).href)
  }
  const { readFileSync } = await import('fs')
  const antes = await importa('antes.ts', recorte(deAntes('components/admin/StandLinksCell.tsx')))
  const agora = await importa('agora.ts', 'type Tradutor = any\n' + recorte(readFileSync('components/admin/StandLinksCell.tsx', 'utf8'), '// Abre o WhatsApp'))
  const L = (t: any) => (k: string, v?: any) => t(`StandLinks.${k}`, v)
  const LINK = 'https://exemplo.test/stand/abc_DEF-123'
  for (const [ev, st] of [['Feira Demo', 'Stand 1'], ["Feira d'Oeste {2026} <x>", "L'Atelier & Cia"]]) {
    ok(agora.waTextGestao(L(tpt), ev, st, LINK) === antes.waTextGestao(ev, st, LINK), `gestão: "${ev}" / "${st}"`)
    for (const prazo of ['17/12/2026', null]) {
      ok(agora.waTextCadastro(L(tpt), ev, `${LINK}/cadastro`, prazo) === antes.waTextCadastro(ev, `${LINK}/cadastro`, prazo),
        `cadastro: "${ev}", prazo ${prazo}`)
    }
  }
  const gestaoEs: string = agora.waTextGestao(L(tes), 'Feria', 'Stand 1', LINK)
  const cadastroEs: string = agora.waTextCadastro(L(tes), 'Feria', `${LINK}/cadastro`, '17/12/2026')
  ok(gestaoEs.includes(LINK) && gestaoEs.includes('NO lo comparta con su equipo'), 'es: gestão leva o link e o aviso')
  ok(cadastroEs.includes(`${LINK}/cadastro`) && cadastroEs.includes('hasta el 17/12/2026'), 'es: cadastro leva o link e o prazo')
  ok(!/\{|\}|undefined|StandLinks/.test(gestaoEs + cadastroEs), 'es: nenhuma variável sobrando')

  // ── 3 ──────────────────────────────────────────────────────────────────────
  console.log('\n── 3. plurais e datas')
  const errados: string[] = []
  for (const n of [0, 1, 2, 10, 1500]) {
    const v = { n: String(n), count: n }
    const esperado: [string, string][] = [
      [tpt('Stand.ocupacao.ativos', v), `${n} ativo${n !== 1 ? 's' : ''}`],
      [tpt('Stand.ocupacao.liberando', { ...v, quando: 'X' }), `· ${n} vaga${n !== 1 ? 's' : ''} liberando às X`],
      [tpt('Stand.ocupacao.disponiveis', v), `· ${n} disponíve${n !== 1 ? 'is' : 'l'}`],
      [tpt('Stand.lista.refazerFotos', v), n === 1 ? '1 foto precisa ser refeita' : `${n} fotos precisam ser refeitas`]
    ]
    for (const [a, b] of esperado) if (a !== b) errados.push(`${a} ≠ ${b}`)
  }
  ok(errados.length === 0, 'plurais pt (0, 1, 2, 10, 1500) iguais à conta de antes', errados)
  writeFileSync(join(dir, 'occ.ts'), deAntes('lib/stand-access/occupancy.ts'))
  const occ = await import(pathToFileURL(join(dir, 'occ.ts')).href)
  const horas = Array.from({ length: 24 }, (_, h) => new Date(Date.UTC(2026, 11, 16, h + 3)))
  ok(horas.every((d) => formatRelease(d) === occ.formatRelease(d) && formatRelease(d, 'pt') === occ.formatRelease(d)),
    'formatRelease pt igual ao de antes nas 24 horas')
  ok(formatRelease(horas[4], 'es') === '16/12/2026 a las 4:00' && formatRelease(horas[1], 'es') === '16/12/2026 a la 1:00' &&
    formatRelease(horas[0], 'es') === '16/12/2026 a las 0:00', 'formatRelease es', [formatRelease(horas[4], 'es'), formatRelease(horas[0], 'es')])
  ok(formatDay(new Date('2026-03-05T12:00:00Z'), 'es') === '05/03/2026', 'formatDay es dd/mm/aaaa')

  // ── 4 ──────────────────────────────────────────────────────────────────────
  console.log('\n── 4. pt × es')
  const p = new Map(todas(pt)); const e = new Map(todas(es))
  ok([...p.keys()].join() === [...e.keys()].join(), `mesmas ${p.size} chaves, mesma ordem`)
  // As opções do plural ("=1 {ativo}") não são variáveis
  const marcas = (s: string) => (s.replace(/(=1|other) \{/g, '$1 (').match(/\{[a-zA-Z]+[,}]|<\/?[a-z]+>/g) || []).sort().join(' ')
  const dif = [...p].filter(([k, v]) => marcas(v) !== marcas(e.get(k) || '')).map(([k]) => k)
  // A ajuda em es foi reescrita em dois pontos (ver 5): as tags podem variar ali.
  ok(dif.every((k) => k.startsWith('StandAjuda.')), 'mesmas {variáveis} e <tags>', dif)
  const resto = [...e].filter(([, v]) => /(?<!\p{L})(você|não|cadastro|equipe|vagas?|credenciad\p{L}+|crachá|catraca|excluir|foi|seu|sua|organização)(?!\p{L})/iu.test(v)).map(([k]) => k)
  ok(resto.length === 0, 'es sem palavras do português', resto)
  const tu = [...e].filter(([, v]) => /(?<!\p{L})(tú|tu|tus|vos|haz|toca|comparte|puedes|tienes|podés|tenés|necesitas)(?!\p{L})/iu.test(v)).map(([k]) => k)
  ok(tu.length === 0, 'es trata por "usted"', tu)
  const lei = [...e].filter(([, v]) => /LGPD|13\.709|(?<!\p{L})(CPF|ley)(?!\p{L})/iu.test(v)).map(([k]) => k)
  ok(lei.length === 0, 'es não cita CPF nem lei brasileira', lei)

  // ── 5 ──────────────────────────────────────────────────────────────────────
  console.log('\n── 5. aviso de segurança do link de gestão, em es')
  for (const k of ['Stand.avisoLinkGestao', 'StandAjuda.link.p1', 'StandLinks.gestao.aviso', 'StandLinks.wa.gestao', 'StandLinks.confirmar.compartilharGestao']) {
    ok(/no l[oa]s? comparta|NO comparta|nunca al equipo/i.test(e.get(k) || ''), k, e.get(k))
  }

  console.log(falhas === 0 ? '\nTODOS PASSARAM' : `\n${falhas} FALHA(S)`)
  process.exit(falhas === 0 ? 0 : 1)
}
main().catch((err) => { console.error(err); process.exit(1) })
