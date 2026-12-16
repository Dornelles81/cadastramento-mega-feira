/**
 * Etapa 5 do i18n (núcleo do painel) — o que NÃO pode mudar em pt e o que o es
 * tem de garantir. Sem banco, sem rede.
 *
 *   npx tsx scripts/test-i18n-painel.ts
 *
 * 1. Cada texto pt existe, letra por letra, no código de ANTES (BASE_ANTES).
 * 2. pt e es com as mesmas chaves, variáveis e tags; es sem português, sem LGPD,
 *    sem CPF e tratando por "usted".
 * 3. Toda chave usada nas telas existe nos dois idiomas.
 * 4. A planilha-modelo é lida de volta nos dois idiomas.
 * 5. Textos montados por função (removido, risco da foto) iguais com e sem tradutor em pt.
 * 6. Nomes de aba do Excel dentro do limite de 31 caracteres.
 */
import { execSync } from 'child_process'
import { readFileSync } from 'fs'
import { createTranslator } from 'next-intl'
import pt from '../messages/pt.json'
import es from '../messages/es.json'
import { colunasDoModelo, lerColuna } from '../lib/stands/planilha-modelo'
import { textoRemocao } from '../lib/participants/removal-label'
import { tituloRiscoDeFace } from '../lib/participants/face-risk'
import { criarFormatadorData } from '../lib/i18n/datas'

// Commit FIXO: a main com o PR #3, sem a tradução do painel.
const BASE_ANTES = '2f6fff7'
const TELAS: Record<string, string> = {
  'app/admin/page.tsx': 'AdminPainel',
  'app/admin/login/page.tsx': 'AdminLogin',
  'app/admin/dashboard/page.tsx': 'AdminPainel',
  'app/admin/approvals/page.tsx': 'AdminAprovacoes',
  'app/admin/stands/page.tsx': 'AdminStands',
  'app/admin/eventos/[slug]/page.tsx': 'AdminEvento',
  'app/admin/eventos/[slug]/participantes/page.tsx': 'AdminPainel',
  'app/admin/eventos/[slug]/approvals/page.tsx': 'AdminAprovacoes',
  'app/admin/eventos/[slug]/stands/page.tsx': 'AdminStands',
  'components/MarcaMegacredenciamento.tsx': 'AdminPainel',
  'components/admin/SyncResumo.tsx': 'AdminSync',
  'components/admin/AvisoRecapturaButton.tsx': 'AdminFotos'
}
const NAMESPACES = [...new Set(Object.values(TELAS))]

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
const todas = (m: any) => new Map(NAMESPACES.flatMap((ns) => folhas(m[ns], ns)))
const P = todas(pt), E = todas(es)
const traduz = (locale: string, messages: any, namespace: string) =>
  createTranslator({ locale, messages, namespace, timeZone: 'America/Sao_Paulo' }) as any

// ── 1 ────────────────────────────────────────────────────────────────────────
console.log(`\n── 1. pt = texto de antes (${BASE_ANTES})`)
// Espaços e quebras não contam (o JSX já os junta) nem o jeito de escrever a variável.
const chata = (s: string) => s.replace(/\\n/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ')
const fonte = chata(
  [...Object.keys(TELAS), 'lib/participants/removal-label.ts', 'lib/participants/face-risk.ts']
    .map((f) => execSync(`git show "${BASE_ANTES}:${f}"`, { encoding: 'utf8', maxBuffer: 20e6 }).replace(/\r\n/g, '\n'))
    .join('\n')
    .replace(/['`]\s*\+\s*\n\s*['`]/g, '') // 'a ' + 'b' em linhas diferentes
)
// Plurais e o texto do removido eram montados por pedaços: conferidos no bloco 5.
const MONTADOS = /^(AdminStands\.rel\.cadastrados|AdminFotos\.nPessoas|Admin(Stands|Evento)\.remocao\.(em|semData))$/
const sumiu = [...P].filter(([k, v]) => !MONTADOS.test(k) && !v.split(/\{\w+\}/).every((parte) => fonte.includes(chata(parte))))
ok(sumiu.length === 0, `${P.size} textos pt conferidos com o código de antes`, sumiu)

// ── 2 ────────────────────────────────────────────────────────────────────────
console.log('\n── 2. pt × es')
ok(JSON.stringify([...P.keys()].sort()) === JSON.stringify([...E.keys()].sort()), 'mesmas chaves',
  [...P.keys()].filter((k) => !E.has(k)).concat([...E.keys()].filter((k) => !P.has(k))))
const vars = (s: string) => [...new Set(s.match(/\{\w+[},]|<\/?\w+>/g) ?? [])].sort().join()
ok([...P].every(([k, v]) => vars(v) === vars(E.get(k) ?? '')), 'mesmas variáveis e tags', [...P].filter(([k, v]) => vars(v) !== vars(E.get(k) ?? '')).map(([k]) => k))
const acha = (re: RegExp) => [...E].filter(([, v]) => re.test(v.replace(/\{\w+\}/g, '')))
ok(acha(/[ãõçêôâà]|\b(você|não|cadastr\w+|participante\w*|credenciad\w+|link|gestor|excluir|deletar|apagar|senha|foi|uma?|para o|do|da|dos|das|em)\b/i).length === 0,
  'es sem português', acha(/[ãõçêôâà]|\b(você|não|cadastr\w+|participante\w*|credenciad\w+|link|gestor|excluir|deletar|apagar|senha|foi|uma?|para o|do|da|dos|das|em)\b/i))
ok(acha(/LGPD|\bCPF\b|\bRG\b|\bCNH\b/).length === 0, 'es sem LGPD nem documento brasileiro', acha(/LGPD|\bCPF\b|\bRG\b|\bCNH\b/))
const TU = /\b(tú|tu|tus|te|ti|contigo|vos|tenés|podés|querés|hacé|entrá|elegí|haz|puedes|tienes|quieres|ingresa|selecciona|escribe|confirma|revisa|copia|intenta|permite)\b/i
ok(acha(TU).length === 0, 'es trata por "usted"', acha(TU))

// Termos revisados pelo usuário em 15/12/2026: valem para o projeto todo.
const VETADOS = /\bmostrador\b|\badentro\b/i
const vetados = folhas(es).filter(([, v]) => VETADOS.test(v))
ok(vetados.length === 0, 'es usa "mesa de acreditación" e "en el predio"', vetados)
ok((es as any).AdminAprovacoes.titulo === '✅ Aprobaciones', 'título das aprovações')

// ── 3 ────────────────────────────────────────────────────────────────────────
console.log('\n── 3. chaves usadas nas telas')
for (const [arquivo, ns] of Object.entries(TELAS)) {
  const codigo = readFileSync(arquivo, 'utf8')
  const usadas = [...codigo.matchAll(/(?<![\w.])t\('([^']+)'/g)].map((m) => m[1])
  const faltam = usadas.filter((k) => !P.has(`${ns}.${k}`) || !E.has(`${ns}.${k}`))
  ok(usadas.length > 0 && faltam.length === 0 && codigo.includes(`useTranslations('${ns}')`), `${arquivo}: ${usadas.length} chaves`, faltam)
  const datas = codigo.match(/toLocale(Date|Time)?String\('pt-BR'/g)
  ok(!datas, `${arquivo}: datas pelo helper`, datas)
}

// ── 4 ────────────────────────────────────────────────────────────────────────
console.log('\n── 4. planilha-modelo nos dois idiomas')
for (const idioma of ['pt', 'es']) {
  const c = colunasDoModelo(idioma)
  const linha = Object.fromEntries(Object.entries(c).map(([k, cab]) => [cab, `valor ${k}`]))
  ok((Object.keys(c) as any[]).every((k) => lerColuna(linha, k) === `valor ${k}`), `modelo ${idioma} é lido de volta inteiro`)
  ok(new Set(Object.values(c)).size === 9, `modelo ${idioma} tem 9 cabeçalhos distintos`)
}
ok(lerColuna({}, 'codigo') === undefined, 'coluna ausente continua ausente')

// ── 5 ────────────────────────────────────────────────────────────────────────
console.log('\n── 5. textos montados por função')
for (const ns of ['AdminEvento', 'AdminStands']) {
  const idioma = { t: traduz('pt', pt, ns), fmt: criarFormatadorData('pt') }
  const casos = [null, { at: null, by: null }, { at: '2026-08-17T15:00:00Z', by: null }, { at: '2026-08-17T15:00:00Z', by: 'x@example.com' }, { at: null, by: 'x@example.com' }]
  ok(casos.every((r) => textoRemocao(r) === textoRemocao(r, idioma)), `${ns}: removido em pt igual ao de antes`, casos.map((r) => [textoRemocao(r), textoRemocao(r, idioma)]))
}
ok(textoRemocao({ at: '2026-08-17T15:00:00Z', by: null }, { t: traduz('es', es, 'AdminEvento'), fmt: criarFormatadorData('es') }) === 'Quitado del equipo el 17/8 (responsable del stand)', 'removido em es')
const rostos: any[] = [{}, { faceUnvalidated: true }, { faceStatus: 'no_face' }, { faceStatus: 'too_small', faceInterocularPx: 50 }, { faceInterocularPx: 70 }, { faceInterocularPx: 120 }]
ok(rostos.every((p) => tituloRiscoDeFace(p) === tituloRiscoDeFace(p, traduz('pt', pt, 'AdminEvento'))), 'risco da foto em pt igual ao de antes')
const st = traduz('pt', pt, 'AdminStands'), fo = traduz('pt', pt, 'AdminFotos')
ok([0, 1, 2, 1500].every((n) => st('rel.cadastrados', { n, total: String(n) }) === `${n} participante${n !== 1 ? 's' : ''} cadastrado${n !== 1 ? 's' : ''}`), 'plural de participantes')
ok([0, 1, 2, 1500].every((n) => fo('nPessoas', { n, total: String(n) }) === `${n} pessoa${n === 1 ? '' : 's'}`), 'plural de pessoas')

// ── 6 ────────────────────────────────────────────────────────────────────────
console.log('\n── 6. Excel')
for (const m of [P, E]) for (const aba of ['abaOcupacao', 'abaParticipantes', 'abaVazios', 'abaInstrucoes']) {
  const nome = m.get(`AdminStands.plan.${aba}`)!
  ok(nome.length <= 31 && !/[\\/?*[\]:]/.test(nome), `aba "${nome}"`)
}

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTODOS PASSARAM')
process.exit(falhas ? 1 : 0)
