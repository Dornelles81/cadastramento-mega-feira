/**
 * Textos que vêm do SERVIDOR: erros da API, login, e-mails, WhatsApp, Excel e PDF.
 * Sem banco e sem enviar nada.
 *
 *   npx tsx scripts/test-i18n-api.ts
 *
 * 1. pt: nenhum texto do servidor sumiu ou mudou em relação à main; e-mails,
 *    WhatsApp, Excel e PDF saem iguais aos de antes (a versão da main é
 *    carregada do git e executada lado a lado).
 * 2. Todo `codigo` que a API devolve tem tradução.
 * 3. es sem português e tratando por "usted".
 * 4. Quem decide o idioma de cada mensagem; i18n desligado = sempre português.
 * 5. Número do responsável: +595 vai direto; brasileiro não muda.
 */
import { execSync } from 'child_process'
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'fs'
import { join, posix, resolve } from 'path'
import { pathToFileURL } from 'url'
import { createTranslator } from 'next-intl'
import * as XLSX from 'xlsx'
import pt from '../messages/pt.json'
import es from '../messages/es.json'
import { localeDoEvento } from '../i18n/config'
import { localeDaRequisicao } from '../lib/i18n/requisicao'
import { codigoDoErroDeLogin, ERROS_LOGIN, mensagemContaBloqueadaPor } from '../lib/auth/erros-login'
import { mensagemDeAprovacao } from '../lib/whatsapp/mensagem-aprovacao'
import { formatApprovalMessage } from '../lib/whatsapp/evolution-client'
import { numeroDoResponsavel } from '../lib/whatsapp/numero-responsavel'
import { respostaCpfDuplicado } from '../lib/participants/cpf-duplicado'
import { resolverIdentidade } from '../lib/participants/documento'
import { prepararTelefone } from '../lib/participants/telefone-internacional'
import { MENSAGEM_FALHA } from '../lib/participants/approval'
import { FACE_TOO_LARGE_MESSAGE } from '../lib/face/size-limit'
import { frasePara, type MotivoRecaptura } from '../lib/participants/recaptura'

// Commit FIXO: a main com o PR #4, sem a tradução dos textos do servidor.
const BASE = '9c70d1d'
const TMP = resolve('node_modules/.cache/test-i18n-api')

let falhas = 0
const ok = (cond: boolean, nome: string, extra: unknown = '') => {
  if (!cond) falhas++
  console.log(`${cond ? 'OK  ' : 'FALHOU'} ${nome}${!cond && extra !== '' ? '  → ' + JSON.stringify(extra, null, 1) : ''}`)
}
const deAntes = (f: string) => execSync(`git show "${BASE}:${f}"`, { encoding: 'utf8', maxBuffer: 20e6, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n')
const deAgora = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n')

/** Executa um arquivo (da main ou de agora) expondo funções internas dele. */
async function carregar(quando: 'antes' | 'agora', arquivo: string, nomes: string[]): Promise<any> {
  const fonte = (quando === 'antes' ? deAntes(arquivo) : deAgora(arquivo))
    .replace(/from '(\.[^']+)'/g, (_, rel) => `from '${pathToFileURL(resolve(posix.join(posix.dirname(arquivo), rel))).href}'`)
    .replace(/^export (async )?function/gm, '$1function')
  mkdirSync(TMP, { recursive: true })
  const destino = join(TMP, `${quando}-${arquivo.replace(/\W+/g, '-')}.ts`)
  writeFileSync(destino, `${fonte}\nexport { ${nomes.join(', ')} }\n`)
  return import(pathToFileURL(destino).href)
}

function folhas(obj: any, prefixo = ''): Array<[string, string]> {
  return Object.entries(obj).flatMap(([k, v]) => {
    const chave = prefixo ? `${prefixo}.${k}` : k
    return typeof v === 'string' ? [[chave, v] as [string, string]] : folhas(v, chave)
  })
}
const junta = (s: string) => s.replace(/\s+/g, ' ').trim()

async function main() {
  // ── 1 ──────────────────────────────────────────────────────────────────────
  console.log(`\n── 1. pt igual ao da main (${BASE})`)
  const alterados = execSync(`git diff --name-only ${BASE} -- pages/api lib`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter((f) => /\.ts$/.test(f))
    .filter((f) => { try { deAntes(f); return true } catch { return false } })
  // Saíram do lugar, e são conferidos por execução mais abaixo.
  const EXECUTADOS = /^lib\/email\/|^pages\/api\/export\/participants\.ts$|^lib\/participants\/recaptura\.ts$/
  const literais = (s: string) => {
    const semComentario = s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    return [...semComentario.matchAll(/'((?:[^'\\\n]|\\.)*)'|`([^`]*)`/g)].map((m) => m[1] ?? m[2]).filter((t) => /[a-zà-ú]{3}.* |[ãõçáéíóúê]/i.test(t))
  }
  const todoServidor = alterados.concat('lib/auth/erros-login.ts', 'lib/event/mensagem-sucesso.ts', 'lib/whatsapp/mensagem-aprovacao.ts').map((f) => literais(deAgora(f)).join('\n')).join('\n')
  const sumiram = alterados.filter((f) => !EXECUTADOS.test(f)).flatMap((f) =>
    literais(deAntes(f)).filter((t) => !t.startsWith('❌') && !todoServidor.includes(t)) // ❌ = console.log
      .map((t) => `${f}: ${t}`))
  // Duas mudanças pedidas: "documento" no lugar de "CPF" e o bloqueio com os minutos, que virou função.
  const esperadas = sumiram.filter((t) => /Este CPF teve um cadastro que foi removido|minutesLeft/.test(t))
  ok(sumiram.length === 2 && esperadas.length === 2, `${alterados.length} arquivos: nenhum texto do servidor sumiu`, sumiram)
  const rf = deAgora('pages/api/register-fixed.ts')
  ok(rf.includes("`Este ${identidade.documentType ? 'documento' : 'CPF'} teve um cadastro que foi removido neste evento. Use o link de ` +"), 'cadastro removido: com CPF, o texto é o de antes')

  const acessoA = await carregar('antes', 'lib/email/stand-access.ts', ['buildHtml', 'buildText'])
  const acessoN = await carregar('agora', 'lib/email/stand-access.ts', ['montarEmailDeAcesso'])
  const emailsAcesso = [null, 'Ana & <Cia>'].flatMap((responsibleName) => [null, new Date('2026-10-19T12:00:00Z')].map((expiresAt) =>
    ({ to: 'x@example.com', responsibleName, standName: 'Stand "A"', standCode: 'A_1', eventName: 'Feira X', link: 'https://example.com/stand/t', expiresAt })))
  ok(emailsAcesso.every((p) => acessoN.montarEmailDeAcesso(p).text === acessoA.buildText(p)), 'e-mail do link de gestão: texto idêntico')
  ok(emailsAcesso.every((p) => junta(acessoN.montarEmailDeAcesso(p).html) === junta(acessoA.buildHtml(p))), 'e-mail do link de gestão: HTML idêntico')
  ok(acessoN.montarEmailDeAcesso(emailsAcesso[0]).subject === 'Credenciamento Feira X — acesso do stand Stand "A"', 'e-mail do link de gestão: assunto')

  const fotoA = await carregar('antes', 'lib/email/recaptura-fotos.ts', ['buildHtml', 'buildText'])
  const fotoN = await carregar('agora', 'lib/email/recaptura-fotos.ts', ['montarEmailDeRecaptura'])
  const pessoas = [{ nome: 'Ana', motivo: 'não há foto no cadastro' }, { nome: 'Beto <b>', motivo: 'o rosto não foi confirmado na foto' }]
  const emailsFoto = [null, 'Ana'].flatMap((responsibleName) => [null, 'https://example.com/p'].flatMap((painelLink) => [1, 2].map((n) =>
    ({ to: 'x@example.com', responsibleName, standName: 'Stand A', standCode: 'A_1', eventName: 'Feira X', painelLink, pessoas: pessoas.slice(0, n) }))))
  ok(emailsFoto.every((p) => fotoN.montarEmailDeRecaptura(p).text === fotoA.buildText(p)), 'e-mail das fotos: texto idêntico')
  ok(emailsFoto.every((p) => junta(fotoN.montarEmailDeRecaptura(p).html) === junta(fotoA.buildHtml(p))), 'e-mail das fotos: HTML idêntico')
  ok(fotoN.montarEmailDeRecaptura(emailsFoto[0]).subject === 'Feira X — 1 foto precisa ser refeita (Stand A)' &&
    fotoN.montarEmailDeRecaptura(emailsFoto[1]).subject === 'Feira X — 2 fotos precisam ser refeitas (Stand A)', 'e-mail das fotos: assunto')

  const motivos: MotivoRecaptura[] = ['sem-foto', 'recusada-device', 'nao-validada', 'medida-baixa']
  const recA = await carregar('antes', 'lib/participants/recaptura.ts', ['frasePara'])
  ok(motivos.every((m) => frasePara(m) === recA.frasePara(m) && frasePara(m, 'pt') === recA.frasePara(m)), 'motivos do "Pedir fotos" idênticos')

  // WhatsApp de aprovação: o texto padrão é lido do código da main.
  const inicio = new Date('2026-10-19T12:00:00Z')
  const dados = { name: 'Ana', cpf: '1', email: null, phone: '51999887766', eventName: 'Feira X', eventStart: inicio }
  for (const f of ['participant-approval', 'approve-participant']) {
    const literal = /const messageTemplate = textConfig\?\.label \|\|\s*('(?:[^'\\]|\\.)*')/.exec(deAntes(`pages/api/admin/${f}.ts`))![1]
    const padrao = new Function(`return ${literal}`)()
    for (const modelo of [null, 'Oi {nome}, {evento} em {data}. Tel {telefone}{email}']) {
      const antes = formatApprovalMessage(modelo || padrao, { name: 'Ana', cpf: '1', email: '', phone: '51999887766', eventName: 'Feira X', eventDate: inicio.toLocaleDateString('pt-BR') })
      ok(mensagemDeAprovacao('pt', modelo, dados) === antes, `${f}: WhatsApp de aprovação idêntico (${modelo ? 'texto personalizado' : 'padrão'})`)
    }
  }

  // Excel e PDF
  const exA = await carregar('antes', 'pages/api/export/participants.ts', ['exportAsExcel', 'exportAsPDF'])
  const exN = await carregar('agora', 'pages/api/export/participants.ts', ['exportAsExcel', 'exportAsPDF'])
  const linhas = [
    { id: 'a', employeeNo: 7, name: 'Ana', cpf: 'CI-PY:1234567', email: null, phone: '+595981123456', stand: { name: 'Stand A' }, eventCode: 'X', faceInterocularPx: 120, createdAt: inicio, consentAccepted: true, deviceInfo: 'ua', consentIp: '::1', customData: {} },
    { id: 'b', name: 'Beto', cpf: '11122233344', email: 'b@example.com', eventCode: 'expointer', faceInterocularPx: null, createdAt: inicio, consentAccepted: false, customData: { __faceUnvalidated: true, estande: 'Z' } },
    ...[0, 40].map((px) => ({ id: `c${px}`, name: 'C', cpf: '1', eventCode: 'X', faceInterocularPx: px, createdAt: inicio, consentAccepted: true, customData: {} }))
  ]
  const gerar = (fn: any, ...extra: any[]) => {
    const r: any = { cab: {} as Record<string, string>, corpo: null }
    fn(linhas, { setHeader: (k: string, v: string) => { r.cab[k] = v }, send: (c: any) => { r.corpo = c } }, ...extra)
    return r
  }
  const planilha = (r: any) => {
    const wb = XLSX.read(r.corpo, { type: 'buffer' })
    return { abas: wb.SheetNames, linhas: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }) as any[][], colunas: wb.Sheets[wb.SheetNames[0]]['!cols'] }
  }
  const xA = gerar(exA.exportAsExcel), xN = gerar(exN.exportAsExcel, 'pt')
  ok(JSON.stringify([xA.cab, planilha(xA)]) === JSON.stringify([xN.cab, planilha(xN)]), 'Excel idêntico (abas, colunas, células, nome do arquivo)')
  const semHora = (s: string) => s.replace(/Gerado em: [^<]+/, '')
  const pA = gerar(exA.exportAsPDF), pN = gerar(exN.exportAsPDF, 'pt')
  ok(semHora(pA.corpo) === semHora(pN.corpo) && JSON.stringify(pA.cab) === JSON.stringify(pN.cab), 'PDF idêntico, byte a byte')
  const xE = planilha(gerar(exN.exportAsExcel, 'es')), pE = gerar(exN.exportAsPDF, 'es').corpo as string
  ok(xE.abas[0] === 'Inscriptos' && xE.linhas[0].length === 14 && new Set(xE.linhas[0]).size === 14, 'Excel es: 14 colunas distintas', xE.linhas[0])
  ok(xE.linhas[0].includes('Documento') && xE.linhas[1].includes('Válido') && xE.linhas[1].includes('Sí') && xE.linhas[2].includes('No medido'), 'Excel es: cabeçalhos e valores', xE.linhas)
  const PORTUGUES = /[ãõç]|(?<!\p{L})(você|não|nome|cadastro|participantes?|relatório|gerado|credenciad\p{L}+|equipe|acesse|foto precisa|organização|seu|sua|válida|clique)(?!\p{L})/iu
  ok(!PORTUGUES.test(pE) && pE.includes('lang="es"') && pE.includes('Informe de inscriptos'), 'PDF es sem português', PORTUGUES.exec(pE)?.[0])

  // ── 2 ──────────────────────────────────────────────────────────────────────
  console.log('\n── 2. códigos')
  const P = pt as any, E = es as any
  const arquivos = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = posix.join(d, n); return statSync(p).isDirectory() ? arquivos(p) : /\.ts$/.test(n) ? [p] : [] })
  const NOS_DOIS = /^lib\/(rate-limit|participants\/approval)\.ts$/
  const faltam: string[] = [], usados = { ErrosApi: new Set<string>(), AdminErrosApi: new Set<string>() }
  for (const f of arquivos('pages/api').concat(arquivos('lib'))) {
    const fonte = deAgora(f)
    const cods = [...fonte.matchAll(/codigo: ([^\n]+)/g)].flatMap((m) => [...m[1].split(/, (?:message|parametros|details)|\}/)[0].matchAll(/'([a-z]\w+)'/g)].map((x) => x[1]))
      .concat(/CODIGO_(BR|EXTERIOR|FALHA)/.test(fonte) ? [...fonte.matchAll(/: '((?:telefone|sem)[A-Z]\w+)'/g)].map((m) => m[1]) : [])
      .filter((c) => c !== 'GET')
    const areas = NOS_DOIS.test(f) ? ['ErrosApi', 'AdminErrosApi'] : /^pages\/api\/admin|^lib\/(api-auth|auth)/.test(f) ? ['AdminErrosApi'] : ['ErrosApi']
    if (/^lib\/(participants\/(telefone|planilha)|stands)/.test(f) && !/internacional/.test(f)) continue // `codigo` de outro assunto
    for (const c of cods) for (const a of areas) {
      usados[a as 'ErrosApi'].add(c)
      if (!P[a][c] || !E[a][c]) faltam.push(`${f}: ${a}.${c}`)
    }
  }
  for (const c of [...Object.keys(ERROS_LOGIN), 'contaBloqueadaPor']) usados.AdminErrosApi.add(c)
  ok(faltam.length === 0, `${usados.ErrosApi.size} códigos públicos e ${usados.AdminErrosApi.size} do painel com tradução`, faltam)
  for (const a of ['ErrosApi', 'AdminErrosApi'] as const) ok(Object.keys(P[a]).every((c) => usados[a].has(c)), `${a}: nenhuma tradução sobrando`, Object.keys(P[a]).filter((c) => !usados[a].has(c)))

  // O texto pt do catálogo é o mesmo que o servidor devolve (literais partidos em
  // linhas são juntados; variáveis viram pedaços).
  const fonteServidor = junta(arquivos('pages/api').concat(arquivos('lib')).map(deAgora).join('\n').replace(/['`]\s*\+\s*\n\s*['`]/g, '')).replace(/\$\{MENSAGEM_TELEFONE\}/g, () => /MENSAGEM_TELEFONE =\s*['`]([^'`]+)/.exec(deAgora('lib/participants/telefone.ts'))![1])
  const excecoes = new Set(['dadosInvalidos', 'documentoDuplicado', 'documentoRemovido', 'cpfRemovido', 'acaoInvalida', 'dadosIncompletos'])
  const diverge = Object.entries(P.ErrosApi as Record<string, string>).filter(([c, v]) => !excecoes.has(c) && !v.split(/\{\w+\}/).every((x) => fonteServidor.includes(junta(x))))
  ok(diverge.length === 0, 'texto pt do catálogo = texto do servidor', diverge)

  const id = (cpf: string, documentType?: string, documentCountry?: string, aceita = true) => resolverIdentidade({ cpf, documentType, documentCountry }, aceita) as any
  const tel = (v: string) => prepararTelefone(v, true) as any
  const casos: any[] = [
    respostaCpfDuplicado(), respostaCpfDuplicado('CI'), id('1'), id('1', 'CI', 'PY', false), id('12345', 'XX', 'PY'), id('12345', 'CI', 'ZZ'), id('1', 'CI', 'PY'),
    ...['999', '559998877661111', '50999887766', '51899887766', '5199887766', '+595 12', '+54 12'].map((v) => ({ codigo: tel(v).codigo, message: tel(v).mensagem })),
    { codigo: 'semBiometria', message: MENSAGEM_FALHA['sem-biometria'] }, { codigo: 'fotoGrandeDemais', message: FACE_TOO_LARGE_MESSAGE }
  ]
  ok(casos.every((c) => P.ErrosApi[c.codigo] === c.message), 'respostas reais batem com o catálogo', casos.filter((c) => P.ErrosApi[c.codigo] !== c.message))
  ok(respostaCpfDuplicado().message.startsWith('Este CPF já possui') && respostaCpfDuplicado('CI').message.startsWith('Este documento já possui') &&
    E.ErrosApi.documentoDuplicado.startsWith('Este documento'), '"documento" quando não é CPF, nos dois idiomas')

  const logins = [...Object.values(ERROS_LOGIN), mensagemContaBloqueadaPor(7)]
  ok(logins.every((m) => codigoDoErroDeLogin(m)), 'login: toda mensagem tem código')
  ok(JSON.stringify(codigoDoErroDeLogin(mensagemContaBloqueadaPor(7))) === '{"codigo":"contaBloqueadaPor","parametros":{"minutos":"7"}}' && codigoDoErroDeLogin('Timeout 10') === null, 'login: minutos e mensagem desconhecida')
  const authAntes = deAntes('pages/api/auth/[...nextauth].ts')
  ok(Object.values(ERROS_LOGIN).every((m) => authAntes.includes(`'${m}'`)) && authAntes.includes('`Conta bloqueada temporariamente. Tente novamente em ${minutesLeft} minuto(s).`'), 'login: textos iguais aos da main')

  const telas = ['components/stand/StandCadastroFlow.tsx', 'app/eventos/[slug]/page.tsx'].map(deAgora)
  ok(telas.every((f) => !/[mM]essage\.includes\(/.test(f)) && telas[0].includes("codigo === 'standLotado'") && telas[1].includes("codigo === 'limiteDoStand'"), 'telas decidem pelo código, não pelo texto')

  // ── 3 ──────────────────────────────────────────────────────────────────────
  console.log('\n── 3. pt × es')
  const NS = ['ErrosApi', 'AdminErrosApi', 'AdminExportacao']
  const pf = new Map(NS.flatMap((n) => folhas(P[n], n))), ef = new Map(NS.flatMap((n) => folhas(E[n], n)))
  ok([...pf.keys()].join() === [...ef.keys()].join(), `mesmas ${pf.size} chaves, mesma ordem`)
  const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
  ok([...pf].every(([k, v]) => vars(v) === vars(ef.get(k)!)), 'mesmas variáveis')
  const emailsEs = [acessoN.montarEmailDeAcesso({ ...emailsAcesso[3], locale: 'es' }), ...emailsFoto.map((p) => fotoN.montarEmailDeRecaptura({ ...p, pessoas: p.pessoas.map((x, i) => ({ ...x, motivo: frasePara(motivos[i], 'es') })), locale: 'es' }))]
  const textosEs: Array<[string, string]> = [...ef, ['whatsapp', mensagemDeAprovacao('es', null, dados)],
    ...motivos.map((m) => [m, frasePara(m, 'es')] as [string, string]),
    ...emailsEs.flatMap((m, i) => [[`email${i}`, `${m.subject}\n${m.text}`], [`html${i}`, m.html.replace(/<[^>]+>/g, ' ')]] as Array<[string, string]>)]
  const acha = (re: RegExp) => textosEs.filter(([, v]) => re.test(v.replace(/\{\w+\}/g, ''))).map(([k, v]) => [k, re.exec(v)?.[0]])
  const PT_SOLTO = /[ãõçêôâ]|(?<!\p{L})(você|não|cadastr\p{L}+|participantes?|credenciad\p{L}+|link|gestor|excluir|senha|foi|uma?|equipe|vagas?|do|da|dos(?! dígitos)|das|em|crachá|catraca|seu|sua)(?!\p{L})/iu
  ok(acha(PT_SOLTO).length === 0, 'es sem português', acha(PT_SOLTO))
  const TU = /(?<!\p{L})(tú|tu|tus|te|ti|vos|haz|toca|(?<!se )comparte|puedes|tienes|podés|tenés|necesitas|intenta|espera|verifica|revisa|escribe|elige|pide)(?!\p{L})/iu
  ok(acha(TU).length === 0, 'es trata por "usted"', acha(TU))
  // CPF só aparece quando a pessoa usou mesmo um CPF.
  const comCpf = textosEs.filter(([, v]) => /LGPD|(?<!\p{L})(CPF|RG|CNH)(?!\p{L})/u.test(v)).map(([k]) => k)
  ok(comCpf.join() === 'ErrosApi.cpfInvalido,ErrosApi.apenasCpf,ErrosApi.cpfDuplicado,ErrosApi.cpfRemovido', 'es só cita CPF a quem usou CPF', comCpf)
  ok(textosEs.every(([, v]) => !/mostrador|adentro/i.test(v)), 'termos vetados')
  const te = createTranslator({ locale: 'es', messages: es as any, namespace: 'ErrosApi' }) as any
  ok(te('cotaAtingida', { limite: '3' }).includes('(3)') && te('recusadoPelaOrganizacao', { nome: 'Ana' }).includes('Ana'), 'variáveis entram no texto')
  ok(emailsEs[0].html.includes('<html lang="es">') && emailsEs[0].text.includes('19 de octubre de 2026') && /NO lo comparta con el equipo/.test(emailsEs[0].text), 'e-mail es: idioma, data e aviso de segurança')

  // ── 4 ──────────────────────────────────────────────────────────────────────
  console.log('\n── 4. quem decide o idioma')
  const liga = { DEFAULT_LOCALE: 'es' }
  ok(localeDoEvento('PY', liga) === 'es' && localeDoEvento('AR', liga) === 'es', 'evento PY ou AR → es')
  ok([null, undefined, '', 'BR', 'XX'].every((p) => localeDoEvento(p, liga) === 'pt'), 'evento sem país → pt, mesmo com a demo em es')
  ok(['PY', 'AR', null].every((p) => localeDoEvento(p, {}) === 'pt'), 'i18n desligado → pt')
  const salvo = process.env.DEFAULT_LOCALE
  delete process.env.DEFAULT_LOCALE
  ok(localeDaRequisicao({ cookies: { NEXT_LOCALE: 'es' } }) === 'pt', 'i18n desligado ignora o cookie')
  process.env.DEFAULT_LOCALE = 'es'
  ok(localeDaRequisicao({ cookies: { NEXT_LOCALE: 'pt' } }) === 'pt' && localeDaRequisicao({ cookies: {} }) === 'es', 'ligado: cookie e, sem cookie, o padrão')
  if (salvo === undefined) delete process.env.DEFAULT_LOCALE; else process.env.DEFAULT_LOCALE = salvo
  ok(mensagemDeAprovacao('es', 'Olá {nome}', dados).startsWith('¡Hola, Ana!'), 'texto personalizado (em português) não vai para evento em espanhol')

  // ── 5 ──────────────────────────────────────────────────────────────────────
  console.log('\n── 5. número do responsável')
  for (const [v, certo] of [
    ['+595 981 123456', '595981123456'], ['+595981123456', '595981123456'], ['+595 (0981) 123-456', '595981123456'], ['595 981 123 456', '595981123456'],
    ['595981123456', '595981123456'], ['+54 11 2345-6789', '5491123456789'], ['+54 9 11 2345-6789', '5491123456789'],
    ['+595 12', null], ['(0981) 123 456', null], ['', null], [null, null],
    ['(55) 99988-7766', '5555999887766'], ['+55 55 99988-7766', '5555999887766'], ['+54 99988-7766', '5554999887766'], ['(51) 3333-4444', null]
  ] as Array<[string | null, string | null]>) ok(numeroDoResponsavel(v) === certo, `${String(v).padEnd(22)} → ${certo ?? 'escolher contato'}`, numeroDoResponsavel(v))
  const celula = deAntes('components/admin/StandLinksCell.tsx')
  const trecho = celula.slice(celula.indexOf('const DDDS_BR'), celula.indexOf('// Abre o WhatsApp')).replace('(raw?: string | null): string | null', '(raw)').replace('let out: string | null', 'let out')
  const antes = new Function(`${trecho}; return normalizePhoneBR`)()
  const mudou: string[] = []
  for (let i = 0; i < 20000; i++) {
    const d = Array.from({ length: 8 + (i % 7) }, () => Math.floor(Math.random() * 10)).join('')
    const v = (i % 3 === 0 ? '+' : '') + (i % 4 === 0 ? '55' : '') + d
    const digitos = v.replace(/\D/g, '')
    if (numeroDoResponsavel(v) !== antes(v) && !(v.startsWith('+') && /^(595|54)/.test(digitos)) && !/^595\d{9}$/.test(digitos)) mudou.push(v)
  }
  ok(mudou.length === 0, '20.000 números: só +595 e +54 mudaram', mudou.slice(0, 5))

  rmSync(TMP, { recursive: true, force: true })
  console.log(falhas === 0 ? '\nTODOS PASSARAM' : `\n${falhas} FALHA(S)`)
  process.exit(falhas === 0 ? 0 : 1)
}
main().catch((e) => { console.error(e); process.exit(1) })
