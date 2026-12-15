/**
 * País padrão do evento, de ponta a ponta (API + banco da DEMO).
 *
 *   DEFAULT_LOCALE=pt node scripts/demo.js dev          # em outro terminal
 *   node scripts/demo.js script scripts/demo/test-pais-evento.ts
 *
 * Cria dois eventos descartáveis (país vazio e PY), com um stand em cada, e os
 * apaga no fim — só o que ele mesmo criou. A foto fica desligada neles: a
 * câmera é testada no navegador.
 */
import { PrismaClient } from '@prisma/client'
import { createHash, randomBytes } from 'crypto'

const endpoint = process.env.DEMO_DB_ENDPOINT || ''
for (const nome of ['DATABASE_URL', 'DIRECT_URL'] as const) {
  let host = ''
  try { host = new URL(String(process.env[nome])).hostname } catch { /* recusa abaixo */ }
  if (!endpoint || !host.startsWith(endpoint) || /wandering-waterfall|rough-smoke/.test(host)) {
    console.error(`ABORTADO: ${nome} não aponta para o banco da demo. Rode pelo scripts/demo.js.`)
    process.exit(1)
  }
}
const prisma = new PrismaClient()
const BASE = process.env.DEMO_BASE_URL || 'http://localhost:3000'
const marca = 'teste-pais-' + Date.now()

let falhas = 0
const ok = (cond: boolean, nome: string, extra: unknown = '') => {
  if (!cond) falhas++
  console.log(`${cond ? 'OK  ' : 'FALHOU'} ${nome}${!cond && extra !== '' ? '  → ' + JSON.stringify(extra) : ''}`)
}
// Um IP por chamada: o limite de 10 cadastros/10 min não é o que se testa aqui.
let ip = 0
async function post(rota: string, corpo: unknown) {
  const r = await fetch(BASE + rota, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.9.8.${++ip}` },
    body: JSON.stringify(corpo)
  })
  return { status: r.status, body: await r.json() as any }
}
const novoToken = () => {
  const token = randomBytes(32).toString('base64url')
  return { token, tokenHash: createHash('sha256').update(token).digest('hex') }
}
function cpfValido() {
  const n = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10))
  const dv = (a: number[]) => { const r = (a.reduce((s, d, i) => s + d * (a.length + 1 - i), 0) * 10) % 11; return r === 10 ? 0 : r }
  n.push(dv(n)); n.push(dv(n))
  return n.join('')
}
const mascara = (c: string) => c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')

async function criarEvento(sufixo: string, defaultCountry: string | null) {
  const slug = `${marca}-${sufixo}`
  const { token, tokenHash } = novoToken()
  const ev = await prisma.event.create({
    data: {
      slug, code: slug.toUpperCase(), name: slug, status: 'active',
      startDate: new Date(Date.now() - 864e5), endDate: new Date(Date.now() + 864e5),
      eventConfigs: { create: { requireFace: false, defaultCountry } }
    }
  })
  await prisma.stand.create({
    data: {
      eventId: ev.id, name: 'Stand Teste', code: 'T-' + sufixo, maxRegistrations: 50,
      accessTokens: { create: { tokenHash, scope: 'register', createdBy: 'teste-pais' } }
    }
  })
  return { id: ev.id, code: ev.code, slug, token }
}

async function main() {
  const br = await criarEvento('br', null)
  const py = await criarEvento('py', 'PY')
  const publico = (ev: typeof br, d: object) => post('/api/register-fixed', { name: 'Pessoa Teste', consent: true, eventCode: ev.code, ...d })
  const stand = (ev: typeof br, d: object) => post('/api/stand-registration', { token: ev.token, name: 'Pessoa Teste', consent: true, ...d })
  const linha = (r: { body: any }) => prisma.participant.findUnique({
    where: { id: r.body.registrationId ?? '-' },
    select: { cpf: true, documentType: true, documentCountry: true, phone: true, customData: true }
  })
  const CI = { cpf: '1.234.567', documentType: 'CI', documentCountry: 'PY', phone: '+595981123456' }

  for (const [nome, enviar] of [['página pública', publico], ['link do stand', stand]] as const) {
    console.log(`\n── país vazio, ${nome}`)
    const cpf = cpfValido()
    const a = await enviar(br, { cpf: mascara(cpf), phone: '(51) 99988-7766' })
    ok(a.status === 201, 'CPF + telefone brasileiro → 201', a)
    const la = await linha(a)
    ok(JSON.stringify(la) === JSON.stringify({ cpf, documentType: null, documentCountry: null, phone: '51999887766', customData: {} }),
      'gravado como sempre: dígitos, sem 55, sem tipo', la)
    const dup = await enviar(br, { cpf, phone: '' })
    ok(dup.status === 409 && dup.body.error === 'CPF already registered', 'CPF repetido → 409', dup)
    const ci = await enviar(br, CI)
    ok(ci.status === 400 && ci.body.message === 'Este evento aceita apenas cadastro com CPF.' || ci.body.error === 'Invalid phone',
      'Cédula + 595 recusados', ci)
    const ci2 = await enviar(br, { ...CI, phone: '' })
    ok(ci2.status === 400 && ci2.body.message === 'Este evento aceita apenas cadastro com CPF.', 'só a Cédula → recusada', ci2)
    const fone = await enviar(br, { cpf: cpfValido(), phone: '+595 981 123456' })
    ok(fone.status === 400 && fone.body.error === 'Invalid phone', 'só o +595 → recusado, como hoje', fone)
  }

  console.log('\n── PY, página pública')
  const b = await publico(py, CI)
  const lb = await linha(b)
  ok(b.status === 201 && lb?.cpf === 'CI-PY:1234567' && lb?.documentType === 'CI' && lb?.documentCountry === 'PY' && lb?.phone === '+595981123456',
    'Cédula + +595', [b, lb])
  const lc = await linha(await publico(py, { cpf: '30.123.456', documentType: 'DNI', documentCountry: 'AR', phone: '+5491123456789' }))
  ok(lc?.cpf === 'DNI-AR:30123456' && lc?.phone === '+5491123456789', 'DNI + +54', lc)
  const cpfPy = cpfValido()
  const ld = await linha(await publico(py, { cpf: mascara(cpfPy), phone: '(51) 99988-7766' }))
  ok(ld?.cpf === cpfPy && ld?.documentType === null && ld?.phone === '51999887766', 'CPF + +55: mesmo formato do evento do Brasil', ld)

  console.log('\n── PY, duplicidade')
  for (const numero of ['1.234.567', '1234567', '1 234 567']) {
    const r = await publico(py, { ...CI, cpf: numero, name: 'Outra Pessoa' })
    ok(r.status === 409 && r.body.error === 'CPF already registered', `pública: Cédula "${numero}" de novo → 409`, r)
  }
  ok((await stand(py, CI)).status === 409, 'link do stand: a mesma Cédula → 409')
  ok((await publico(py, { cpf: cpfPy })).status === 409, 'CPF de novo → 409')
  ok((await publico(py, { ...CI, documentCountry: 'AR' })).status === 201, 'mesmo número, CI da Argentina → outra pessoa, 201')
  const corrida = await Promise.all([1, 2, 3].map(() => publico(py, { ...CI, cpf: '7654321' })))
  ok(corrida.map((r) => r.status).sort().join() === '201,409,409', 'três envios simultâneos da mesma Cédula → 1 grava, 2 recusados', corrida.map((r) => r.status))
  ok(await prisma.participant.count({ where: { eventId: py.id, cpf: 'CI-PY:7654321' } }) === 1, 'uma linha só no banco')

  console.log('\n── PY, link do stand')
  const le = await linha(await stand(py, { ...CI, cpf: '2.345.678', phone: '+595 0981 123 456' }))
  ok(le?.cpf === 'CI-PY:2345678' && le?.phone === '+595981123456', 'Cédula + +595', le)

  console.log('\n── edição por link')
  const { token, tokenHash } = novoToken()
  const alvo = b.body.registrationId
  await prisma.participantEditToken.create({ data: { participantId: alvo, tokenHash, expiresAt: new Date(Date.now() + 864e5) } })
  const lido = await (await fetch(`${BASE}/api/participants/get?token=${token}`, { headers: { 'x-forwarded-for': '10.9.7.1' } })).json() as any
  ok(lido.participant?.phone === '+595981123456', 'abre com o código do país', lido)
  const fone = async () => (await prisma.participant.findUnique({ where: { id: alvo } }))?.phone
  const ed = async (phone: string) => (await post('/api/participants/update', { token, phone })).status
  ok(await ed('+595981123456') === 200 && await fone() === '+595981123456', 'salvar sem mexer mantém o +595', await fone())
  ok(await ed('+54 9 11 2345-6789') === 200 && await fone() === '+5491123456789', 'trocar para +54', await fone())
  ok(await ed('+595 123') === 400 && await fone() === '+5491123456789', 'inválido → 400 e nada muda', await fone())
  await prisma.eventConfig.update({ where: { eventId: py.id }, data: { defaultCountry: null } })
  ok(await ed('+5491123456789') === 200, 'evento voltou a Brasil: quem já tem +54 ainda consegue salvar')
}

main()
  .catch((e) => { falhas++; console.error(e) })
  .finally(async () => {
    const r = await prisma.event.findMany({ where: { slug: { startsWith: marca } }, select: { id: true } })
    const eventos = r.map((e) => e.id)
    await prisma.participant.deleteMany({ where: { eventId: { in: eventos } } })
    await prisma.event.deleteMany({ where: { id: { in: eventos } } })
    console.log(`\nlimpeza: ${eventos.length} eventos de teste apagados`)
    await prisma.$disconnect()
    console.log(falhas === 0 ? 'TODOS PASSARAM' : `${falhas} FALHA(S)`)
    process.exit(falhas === 0 ? 0 : 1)
  })
