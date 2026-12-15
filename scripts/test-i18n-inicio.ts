/**
 * Etapa 4 do i18n (página inicial) — sem banco, sem rede.
 *
 *   npx tsx scripts/test-i18n-inicio.ts
 *
 * 1. Cada texto pt existe, letra por letra, na página de ANTES (BASE_ANTES), e
 *    nenhum texto da página de antes ficou de fora.
 * 2. pt e es com as mesmas chaves e tags; es sem português, sem "tú/vos" e sem
 *    citar CPF ou lei brasileira.
 * 3. PENDENTES: trechos que só valem para o Brasil ficam IGUAIS ao pt até haver
 *    decisão. Ao decidir, traduza em es.json e tire a chave da lista.
 */
import { execSync } from 'child_process'
import pt from '../messages/pt.json'
import es from '../messages/es.json'

// Commit FIXO: o main com o PR #2, sem a tradução da página inicial.
const BASE_ANTES = '61e96c1'

const PENDENTES = [
  'terminal.pessoa',
  'clientes.expodireto.lugar', 'clientes.fenasoja.lugar', 'clientes.expofest.lugar', 'clientes.feicap.lugar',
  'clientes.feaagri.lugar', 'clientes.construsul.lugar', 'clientes.expoagas.lugar',
  'frentes.estacionamento.texto',
  'ficha.privacidade.titulo',
  'rodape.operada', 'rodape.registro'
]
// Marca, domínio, e-mail e medida: iguais nos dois idiomas, ficam no código.
const FIXOS = ['mega', 'credenciamento', 'entrada', 'estacionamento', 'feira', 'megacredenciamento.com.br', 'megafeira@megafeira.com', '0,8 s']

let falhas = 0
const ok = (cond: boolean, nome: string, extra: unknown = '') => {
  if (!cond) falhas++
  console.log(`${cond ? 'OK  ' : 'FALHOU'} ${nome}${!cond && extra !== '' ? '  → ' + JSON.stringify(extra, null, 1) : ''}`)
}
function folhas(obj: any, prefixo = ''): Array<[string, string]> {
  return Object.entries(obj).flatMap(([k, v]) => {
    const chave = prefixo ? `${prefixo}.${k}` : k
    return typeof v === 'string' ? [[chave, v] as [string, string]] : folhas(v, chave)
  })
}
const limpa = (s: string) => s.replace(/\s+/g, ' ').trim()
const p = new Map(folhas(pt.Inicio))
const e = new Map(folhas(es.Inicio))

console.log(`\n── 1. pt = página de antes (${BASE_ANTES})`)
const fonte = execSync(`git show "${BASE_ANTES}:app/page.tsx"`, { encoding: 'utf8' })
const jsx = fonte.slice(fonte.indexOf('export default function')).replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
const visiveis = [...jsx.slice(jsx.indexOf('<div')).matchAll(/>([^<>{}]+)</g)].map((m) => limpa(m[1])).filter(Boolean)
  .concat([...jsx.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1]))
const pedacos = [...p].flatMap(([k, v]) => v.split(/<\/?b>/).map((x) => [k, limpa(x)] as const)).filter(([, x]) => x)
const ausentes = pedacos.filter(([, x]) => !visiveis.includes(x))
ok(ausentes.length === 0, `${pedacos.length} trechos pt iguais aos da página de antes`, ausentes)
const usados = new Set([...pedacos.map(([, x]) => x), ...FIXOS])
const esquecidos = visiveis.filter((v) => !usados.has(v))
ok(visiveis.length > 100 && esquecidos.length === 0, `nenhum dos ${visiveis.length} textos de antes ficou de fora`, esquecidos)

console.log('\n── 2. pt × es')
ok([...p.keys()].join() === [...e.keys()].join(), `mesmas ${p.size} chaves, mesma ordem`)
const tags = (s = '') => (s.match(/<\/?[a-z]+>|\{[^}]*\}/g) || []).join(' ')
const dif = [...p].filter(([k, v]) => tags(v) !== tags(e.get(k))).map(([k]) => k)
ok(dif.length === 0, 'mesmas <tags>', dif)
const decididos = [...e].filter(([k]) => !PENDENTES.includes(k)).concat(folhas(es.Layout, 'Layout'))
const acha = (rx: RegExp) => decididos.filter(([, v]) => rx.test(v)).map(([k]) => k)
const resto = acha(/[ãõç]|(?<!\p{L})(você|não|cadastro|equipe|vagas?|crachá|catracas?|bilheteria|ingresso|pátio|portão|uma|com|em|seu|sua)(?!\p{L})/iu)
ok(resto.length === 0, 'es sem palavras do português', resto)
const tu = acha(/(?<!\p{L})(tú|tu|tus|vos|haz|toca|puedes|tienes|podés|tenés|cuéntanos|contáctanos|escríbenos)(?!\p{L})/iu)
ok(tu.length === 0, 'es trata por "usted"', tu)
const brasil = acha(/LGPD|13\.709|CNPJ|Rio Grande|(?<!\p{L})(CPF|RS|ley)(?!\p{L})/iu)
ok(brasil.length === 0, 'es não cita CPF, CNPJ nem lei brasileira', brasil)

console.log('\n── 3. pendentes de decisão')
const mexidos = PENDENTES.filter((k) => !p.has(k) || p.get(k) !== e.get(k))
ok(mexidos.length === 0, `${PENDENTES.length} trechos só do Brasil continuam iguais ao pt`, mexidos)

console.log(falhas === 0 ? '\nTODOS PASSARAM' : `\n${falhas} FALHA(S)`)
process.exit(falhas === 0 ? 0 : 1)
