/**
 * Etapa 2 do i18n (cadastro público) — o que NÃO pode mudar em pt e o que o es
 * tem de garantir. Sem banco, sem rede.
 *
 *   npx tsx scripts/test-i18n-cadastro.ts
 *
 * 1. Cada texto pt dos namespaces do cadastro existe, letra por letra, no
 *    código de ANTES (BASE_ANTES) — a tradução só moveu o texto de lugar.
 * 2. pt e es têm as mesmas chaves.
 * 3. Mensagens que vinham de libs batem com a lib (tamanho da foto, telefone).
 * 4. Países: pt idêntico à lista fixa; es gerado por Intl.DisplayNames.
 * 5. Consentimento: 1.0 idêntica à de ANTES; 1.0-es existe, não cita lei, e o
 *    carimbo grava '1.0-es'.
 */
import { execSync } from 'child_process'
import { writeFileSync, mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { pathToFileURL } from 'url'
import pt from '../messages/pt.json'
import es from '../messages/es.json'
import { FACE_TOO_LARGE_MESSAGE } from '../lib/face/size-limit'
import { validarTelefone, MENSAGEM_TELEFONE } from '../lib/participants/telefone'
import { PAISES, PAISES_DESTAQUE, paisesDestaque, paisesRestantes } from '../lib/participants/paises'
import {
  renderConsent, buildConsentVars, resolveConsentStamp, isConsentVersionValid, ConsentVersionMismatch
} from '../lib/consent'

let falhas = 0
const ok = (cond: boolean, nome: string, extra = '') => {
  if (!cond) falhas++
  console.log(`${cond ? 'OK  ' : 'FALHOU'} ${nome}${!cond && extra ? '  → ' + extra : ''}`)
}

// O "antes" é um commit FIXO: o último do main sem nada de i18n. Era HEAD, e o
// teste passou a falhar no instante em que a própria tradução foi commitada.
const BASE_ANTES = '4a92e89'

const NAMESPACES = ['Cadastro', 'Captura', 'Formulario', 'Anexo'] as const

function folhas(obj: any, prefixo = ''): Array<[string, string]> {
  const out: Array<[string, string]> = []
  for (const [k, v] of Object.entries(obj)) {
    const chave = prefixo ? `${prefixo}.${k}` : k
    if (typeof v === 'string') out.push([chave, v])
    else if (Array.isArray(v)) v.forEach((item, i) => out.push([`${chave}[${i}]`, String(item)]))
    else out.push(...folhas(v, chave))
  }
  return out
}

// ── 1. pt = texto de antes ──────────────────────────────────────────────────
const ARQUIVOS_HEAD = [
  'app/eventos/[slug]/page.tsx',
  'components/EnhancedFaceCapture.tsx',
  'components/DynamicForm.tsx',
  'components/DocumentField.tsx',
  'components/FileField.tsx',
  'lib/participants/telefone.ts',
  'lib/face/size-limit.ts',
]
const fonteHead = ARQUIVOS_HEAD
  .map((f) => execSync(`git show "${BASE_ANTES}:${f}"`, { encoding: 'utf8', maxBuffer: 20e6 }))
  .join('\n')
  // o código tem "\n" como escape dentro de string; a mensagem tem a quebra real
  .replace(/\\n/g, '\n')
  .replace(/\\"/g, '"')

// Pedaços literais de uma mensagem: corta em {variável}, <tag> e quebras de
// linha (o código antigo emendava strings com '+' e quebrava JSX em linhas).
const pedacos = (msg: string) =>
  msg.split(/\{[^}]*\}|<\/?[a-z]+>|\n/).map((p) => p.trim()).filter((p) => p.length >= 3)

// Montadas por concatenação no código antigo ('...' + '...', ${CONSTANTE}):
// conferidas contra a PRÓPRIA lib na seção 3, não por busca de texto.
const CONFERIDAS_NA_LIB = new Set(['Captura.errors.tooLarge', ...Object.keys(pt.Formulario.telefone).map((k) => 'Formulario.telefone.' + k)])

console.log('\n── 1. pt = texto de antes (4a92e89)')
let conferidos = 0
const ausentes: string[] = []
for (const ns of NAMESPACES) {
  for (const [chave, valor] of folhas((pt as any)[ns])) {
    if (CONFERIDAS_NA_LIB.has(`${ns}.${chave}`)) continue
    for (const p of pedacos(valor)) {
      conferidos++
      // JSX quebrado em linhas: compara ignorando o espaçamento
      const achou = fonteHead.includes(p) ||
        fonteHead.replace(/\s+/g, ' ').includes(p.replace(/\s+/g, ' '))
      if (!achou) ausentes.push(`${ns}.${chave}: "${p}"`)
    }
  }
}
ok(ausentes.length === 0, `${conferidos} trechos pt encontrados no código de antes`, ausentes.join('\n    '))

// ── 2. mesmas chaves ────────────────────────────────────────────────────────
console.log('\n── 2. pt e es com as mesmas chaves')
for (const ns of NAMESPACES) {
  const a = folhas((pt as any)[ns]).map(([k]) => k).sort().join('|')
  const b = folhas((es as any)[ns]).map(([k]) => k).sort().join('|')
  ok(a === b, `${ns}: mesmas chaves`)
}
const vars = (s: string) => (s.match(/\{[a-z]+\}|<[a-z]+>/gi) || []).sort().join(',')
const varsDiferentes: string[] = []
for (const ns of NAMESPACES) {
  const mapaEs = new Map(folhas((es as any)[ns]))
  for (const [k, v] of folhas((pt as any)[ns])) {
    if (vars(v) !== vars(mapaEs.get(k) || '')) varsDiferentes.push(`${ns}.${k}`)
  }
}
ok(varsDiferentes.length === 0, 'es usa as mesmas {variáveis} e <tags> do pt', varsDiferentes.join(', '))
const restoPt = folhas((es as any).Cadastro).concat(folhas((es as any).Captura), folhas((es as any).Formulario), folhas((es as any).Anexo))
  .filter(([, v]) => /\b(você|não|cadastro|câmera|obrigatório)\b/i.test(v))
ok(restoPt.length === 0, 'es sem palavras típicas do português', restoPt.map(([k]) => k).join(', '))

// ── 3. mensagens que vinham de libs ─────────────────────────────────────────
console.log('\n── 3. mensagens que vêm de libs')
ok(pt.Captura.errors.tooLarge === '❌ ' + FACE_TOO_LARGE_MESSAGE, 'tooLarge pt = "❌ " + FACE_TOO_LARGE_MESSAGE')
ok(pt.Formulario.telefone.padrao === MENSAGEM_TELEFONE, 'telefone.padrao = MENSAGEM_TELEFONE')
const amostras: Record<string, string> = {
  incompleto: '5199',
  digitosDemais: '559998877661',
  dddInvalido: '(50) 99999-9999',
  celularSem9: '51 81234-5678',
  faltaDigito: '5199887766',
}
for (const [codigo, entrada] of Object.entries(amostras)) {
  const r = validarTelefone(entrada)
  ok(!r.ok && r.codigo === codigo && r.mensagem === (pt.Formulario.telefone as any)[codigo],
    `telefone "${entrada}" → ${codigo}, mensagem pt idêntica à da lib`,
    JSON.stringify(r))
}
ok(validarTelefone('(51) 99988-7766').ok, 'telefone válido continua válido')

// ── 4. países ───────────────────────────────────────────────────────────────
console.log('\n── 4. países')
const destaquePt = paisesDestaque()
const restantesPt = paisesRestantes()
ok(JSON.stringify(paisesDestaque('pt')) === JSON.stringify(destaquePt), 'pt explícito = padrão')
ok(destaquePt.map((p) => p.codigo).join() === PAISES_DESTAQUE.join(), 'destaques pt na ordem de sempre')
ok(destaquePt.every((p) => PAISES.find((x) => x.codigo === p.codigo)!.nome === p.nome), 'destaques pt com o nome fixo')
ok(JSON.stringify(restantesPt) ===
  JSON.stringify(PAISES.filter((p) => !(PAISES_DESTAQUE as readonly string[]).includes(p.codigo))),
  'restantes pt = lista fixa, mesma ordem')
const destaqueEs = paisesDestaque('es')
const restantesEs = paisesRestantes('es')
ok(destaqueEs.map((p) => p.codigo).join() === PAISES_DESTAQUE.join(), 'destaques es: mesmos códigos, mesma ordem')
ok(restantesEs.map((p) => p.codigo).sort().join() === restantesPt.map((p) => p.codigo).sort().join(),
  'restantes es: mesmo conjunto de códigos')
const nomeEs = (c: string) => [...destaqueEs, ...restantesEs].find((p) => p.codigo === c)?.nome
ok(nomeEs('PY') === 'Paraguay', 'PY → Paraguay', nomeEs('PY'))
ok(nomeEs('DE') === 'Alemania', 'DE → Alemania', nomeEs('DE'))
ok(nomeEs('BR') === 'Brasil', 'BR → Brasil', nomeEs('BR'))
ok(nomeEs('ZA') === 'Sudáfrica', 'ZA → Sudáfrica', nomeEs('ZA'))
const col = new Intl.Collator('es')
ok(restantesEs.every((p, i) => i === 0 || col.compare(restantesEs[i - 1].nome, p.nome) <= 0), 'restantes es em ordem alfabética es')
const iguaisAoCodigo = [...destaqueEs, ...restantesEs].filter((p) => p.nome === p.codigo)
ok(iguaisAoCodigo.length === 0, 'nenhum país es ficou só com o código', iguaisAoCodigo.map((p) => p.codigo).join())

// ── 5. consentimento ────────────────────────────────────────────────────────
console.log('\n── 5. consentimento')
const ev = {
  name: 'Feria Demo 2026', startDate: '2026-12-20T00:00:00.000Z', endDate: '2026-12-22T00:00:00.000Z',
  venueName: 'Centro de Convenciones', venueCity: 'Asunción', venueState: 'PY', organizerEmail: null,
}
// O módulo de ANTES, importado de um arquivo temporário, para comparar 1.0
const dir = mkdtempSync(join(tmpdir(), 'consent-head-'))
const arqHead = join(dir, 'consent-head.ts')
writeFileSync(arqHead, execSync(`git show "${BASE_ANTES}:lib/consent/index.ts"`, { encoding: 'utf8' }))

async function main() {
  const head = await import(pathToFileURL(arqHead).href)
  const antes = head.renderConsent('1.0', head.buildConsentVars(ev))
  ok(renderConsent('1.0', buildConsentVars(ev)) === antes, '1.0 sem versão = HEAD, byte a byte')
  ok(renderConsent('1.0', buildConsentVars(ev, undefined, '1.0')) === antes, '1.0 com versão = HEAD, byte a byte')
  const stamp10 = resolveConsentStamp({ ...ev, eventConfigs: { consentTermVersion: '1.0' } }, '1.0')
  const stamp10Head = head.resolveConsentStamp({ ...ev, eventConfigs: { consentTermVersion: '1.0' } }, '1.0')
  ok(JSON.stringify(stamp10) === JSON.stringify(stamp10Head), 'carimbo 1.0 = HEAD')

  ok(isConsentVersionValid('1.0-es'), '1.0-es registrada')
  const termoEs = renderConsent('1.0-es', buildConsentVars(ev, undefined, '1.0-es'))!
  ok(!!termoEs && !/\{\{/.test(termoEs), '1.0-es renderiza sem placeholder sobrando')
  // \b do JS não conhece acento ("leyó" casaria "ley"): fronteira por letra Unicode
  ok(!new RegExp('LGPD|13\\.709|(?<!\\p{L})(lei|ley|art\\.)(?!\\p{L})', 'iu').test(termoEs), '1.0-es não cita lei nem artigo')
  ok(termoEs.includes('20/12/2026') && termoEs.includes('22/12/2026'), '1.0-es com datas dd/mm/aaaa')
  ok(termoEs.includes('credencial con código QR') && termoEs.includes('número de documento'), '1.0-es com padrões em espanhol')
  ok(!/crachá|secretaria do evento|CPF/.test(termoEs), '1.0-es sem padrão em português')
  ok(termoEs.includes('privacidade@megacredenciamento.com.br') || termoEs.includes('@'), '1.0-es tem canal de contato')

  const stampEs = resolveConsentStamp({ ...ev, eventConfigs: { consentTermVersion: '1.0-es' } }, '1.0-es')
  ok(stampEs.consentTermVersion === '1.0-es', 'carimbo grava consentTermVersion = "1.0-es"')
  ok(stampEs.consentText === termoEs, 'carimbo grava o texto es renderizado no servidor')
  let barrou = false
  try { resolveConsentStamp({ ...ev, eventConfigs: { consentTermVersion: '1.0-es' } }, '1.0') }
  catch (e) { barrou = e instanceof ConsentVersionMismatch }
  ok(barrou, 'evento em 1.0-es recusa eco "1.0" (corrida)')

  console.log(falhas === 0 ? '\nTODOS PASSARAM' : `\n${falhas} FALHA(S)`)
  process.exit(falhas === 0 ? 0 : 1)
}
main().catch((e) => { console.error(e); process.exit(1) })
