/**
 * Etapa 4 do i18n (página inicial) — sem banco, sem rede.
 *
 *   npx tsx scripts/test-i18n-inicio.ts
 *
 * 1. Cada texto pt existe, letra por letra, na página de ANTES (BASE_ANTES), e
 *    nenhum texto da página de antes ficou de fora.
 * 2. pt e es com as mesmas chaves e tags; es sem português, sem "tú/vos" e sem
 *    citar CPF ou lei brasileira.
 * 3. Serviços em es: só o credenciamento facial é oferecido fora do Brasil.
 *    Bilheteria e estacionamento são "bajo consulta", sem prometer equipe, e a
 *    emissão fiscal não é citada. WhatsApp com mensagem pronta só em es.
 */
import { execSync } from 'child_process'
import { readFileSync } from 'fs'
import pt from '../messages/pt.json'
import es from '../messages/es.json'

// Commit FIXO: o main com o PR #2, sem a tradução da página inicial.
const BASE_ANTES = '61e96c1'

// Nomes próprios do Brasil: ficam em português no es, com "Brasil" no lugar do estado.
const NOMES_PROPRIOS = /^clientes\.\w+\.lugar$|^rodape\./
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
const decididos = [...e].filter(([k]) => !NOMES_PROPRIOS.test(k)).concat(folhas(es.Layout, 'Layout'))
const acha = (rx: RegExp) => decididos.filter(([, v]) => rx.test(v)).map(([k]) => k)
const resto = acha(/[ãõç]|(?<!\p{L})(você|não|cadastro|equipe|vagas?|crachá|catracas?|bilheteria|ingresso|pátio|portão|uma|com|em|seu|sua)(?!\p{L})/iu)
ok(resto.length === 0, 'es sem palavras do português', resto)
const tu = acha(/(?<!\p{L})(tú|tu|tus|vos|haz|toca|puedes|tienes|podés|tenés|cuéntanos|contáctanos|escríbenos)(?!\p{L})/iu)
ok(tu.length === 0, 'es trata por "usted"', tu)
const brasil = acha(/LGPD|13\.709|CNPJ|Rio Grande|(?<!\p{L})(CPF|RS|ley)(?!\p{L})/iu)
ok(brasil.length === 0, 'es não cita CPF, CNPJ nem lei brasileira', brasil)

const nomes = [...e].filter(([k]) => NOMES_PROPRIOS.test(k))
ok(nomes.length === 9 && nomes.every(([, v]) => !/(?<!\p{L})RS(?!\p{L})|Misiones/u.test(v)), 'clientes e rodapé sem "RS" nem "Misiones"', nomes)
ok(nomes.filter(([k]) => k !== 'rodape.operada').every(([, v]) => v.endsWith(', Brasil')), 'clientes e rodapé dizem "Brasil"', nomes)

console.log('\n── 3. serviços em es')
const v = (k: string) => e.get(k) || ''
for (const s of ['entrada', 'estacionamento', 'feira']) {
  ok(v(`frentes.${s}.papel`).endsWith('bajo consulta') && /Consulte/.test(v(`frentes.${s}.texto`)), `${s}: bajo consulta`)
  ok(!/nuestro equipo|personal|en el lugar|fiscal|factura/i.test(v(`frentes.${s}.papel`) + v(`frentes.${s}.texto`)), `${s}: não promete equipe nem emissão fiscal`)
}
ok(!/fiscal|factura/i.test([...e].filter(([k]) => k !== 'rodape.registro').map(([, x]) => x).join(' ')), 'fiscal só no CNPJ do rodapé')
for (const [k, x] of [...e, ['Layout.description', es.Layout.description]] as [string, string][]) {
  if (/estacionamiento|boletería/i.test(x) && /^(hero|frentes\.intro|contato|Layout)/.test(k)) ok(/bajo consulta|consulte/i.test(x), `${k}: diz que é sob consulta`, x)
}
const agora = readFileSync('app/page.tsx', 'utf8')
ok(fonte.includes('href="https://wa.me/5551992456196"') && agora.includes("const WHATSAPP = 'https://wa.me/5551992456196'") && /=== 'es' \? .*encodeURIComponent\(MENSAGEM_ES\).* : WHATSAPP/.test(agora),
  'WhatsApp: mesmo número; mensagem pronta só em es')

console.log(falhas === 0 ? '\nTODOS PASSARAM' : `\n${falhas} FALHA(S)`)
process.exit(falhas === 0 ? 0 : 1)
