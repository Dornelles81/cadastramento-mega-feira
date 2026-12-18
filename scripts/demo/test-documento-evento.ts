/**
 * "Pedir documento no cadastro", de ponta a ponta (APIs + banco da DEMO).
 *
 *   node scripts/demo.js dev                       # em outro terminal
 *   node scripts/demo.js script scripts/demo/test-documento-evento.ts
 *
 * Três eventos descartáveis: opção não definida, ligada e desligada. Cada um
 * tem um campo de arquivo obrigatório (tela Campos) e um documento obrigatório
 * (tela Documentos). Apaga só o que criou. Com MANTER=<arquivo>, deixa os
 * eventos no banco e grava ali os links, para o teste da tela; rode de novo com
 * LIMPAR=sim para apagar.
 */
import './_guarda'
import { createHash, randomBytes } from 'crypto'
import { writeFileSync } from 'fs'
import { prisma } from '../../lib/prisma'
import { decryptDocuments } from '../../lib/documents'

const BASE = process.env.DEMO_BASE_URL || 'http://localhost:3000'
const PREFIXO = 'teste-doc-'
let falhas = 0
const ok = (cond: boolean, nome: string, extra: unknown = '') => {
  if (!cond) falhas++
  console.log(`${cond ? 'OK  ' : 'FALHOU'} ${nome}${!cond && extra !== '' ? '  → ' + JSON.stringify(extra).slice(0, 300) : ''}`)
}
let ip = 0
const post = async (rota: string, corpo: unknown) => {
  const r = await fetch(BASE + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.9.6.${++ip}` }, body: JSON.stringify(corpo) })
  return { status: r.status, body: (await r.json()) as any }
}
const get = async (rota: string) => (await fetch(BASE + rota)).json() as Promise<any>
function cpfValido() {
  const n = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10))
  const dv = (a: number[]) => { const r = (a.reduce((s, d, i) => s + d * (a.length + 1 - i), 0) * 10) % 11; return r === 10 ? 0 : r }
  n.push(dv(n)); n.push(dv(n))
  return n.join('')
}
const IMG = { imageData: 'data:image/jpeg;base64,' + Buffer.from('documento de teste').toString('base64'), fileName: 'doc.jpg', fileSize: 18 }
const COMPLETO = { documents: { rg_foto: IMG, cnh: IMG } }

async function criar(sufixo: string, requestDocuments: boolean | null) {
  const slug = PREFIXO + sufixo + '-' + Date.now()
  const token = randomBytes(32).toString('base64url')
  const ev = await prisma.event.create({
    data: {
      slug, code: slug.toUpperCase(), name: slug, status: 'active',
      startDate: new Date(Date.now() - 864e5), endDate: new Date(Date.now() + 864e5),
      eventConfigs: { create: { requireFace: false, requestDocuments } },
      customFields: { create: [{ fieldName: 'rg_foto', label: 'Foto do RG', type: 'file', required: true, options: ['jpg', 'png'], validation: { enableOCR: true } }] },
      documentConfigs: { create: [{ documentType: 'cnh', label: 'CNH', required: true }] },
      stands: { create: [{ name: 'Stand Teste', code: 'T-' + sufixo, maxRegistrations: 50, accessTokens: { create: { tokenHash: createHash('sha256').update(token).digest('hex'), scope: 'register', createdBy: 'teste-doc' } } }] }
    }
  })
  return { id: ev.id, slug, code: ev.code, token }
}

async function limpar() {
  const evs = await prisma.event.findMany({ where: { slug: { startsWith: PREFIXO } }, select: { id: true } })
  await prisma.participant.deleteMany({ where: { eventId: { in: evs.map((e) => e.id) } } })
  const r = await prisma.event.deleteMany({ where: { id: { in: evs.map((e) => e.id) } } })
  console.log(`\nlimpeza: ${r.count} eventos de teste apagados`)
}

async function main() {
  if (process.env.LIMPAR === 'sim') return
  const eventos = { nulo: await criar('nulo', null), sim: await criar('sim', true), nao: await criar('nao', false) }
  if (process.env.MANTER) {
    writeFileSync(process.env.MANTER, JSON.stringify(Object.fromEntries(Object.entries(eventos).map(([k, e]) => [k, `${BASE}/stand/${e.token}`]))))
    console.log('eventos mantidos para o teste da tela')
    return
  }
  const doc = async (id: string) => {
    const p = await prisma.participant.findUnique({ where: { id }, select: { documents: true, customData: true } })
    return { docs: Object.keys(decryptDocuments(p?.documents as any) || {}).sort().join(','), custom: p?.customData }
  }
  for (const [nome, ev] of Object.entries(eventos)) {
    console.log(`\n── opção ${nome}`)
    const campos = await get(`/api/form-fields?eventCode=${ev.slug}`)
    const docs = await get(`/api/public/document-fields?eventCode=${ev.slug}`)
    const temCampo = campos.fields.some((f: any) => f.fieldName === 'rg_foto')
    ok(temCampo === (nome !== 'nao'), `formulário ${nome === 'nao' ? 'sem' : 'com'} o campo de arquivo`)
    ok(docs.documents.length === (nome === 'nao' ? 0 : 1) && docs.cobrarObrigatorio === (nome === 'sim'),
      `tela Documentos: ${nome === 'nao' ? 'nada' : '1 documento'}, cobra=${nome === 'sim'}`, docs)

    for (const [via, enviar] of [
      ['página pública', (d: object) => post('/api/register-fixed', { name: 'Pessoa Teste', consent: true, eventCode: ev.code, cpf: cpfValido(), ...d })],
      ['link do stand', (d: object) => post('/api/stand-registration', { token: ev.token, name: 'Pessoa Teste', consent: true, cpf: cpfValido(), ...d })]
    ] as const) {
      const sem = await enviar({ customData: { cargo: 'x' } })
      if (nome === 'sim') ok(sem.status === 400 && sem.body.codigo === 'documentoObrigatorio' && !!sem.body.parametros?.label, `${via}: sem documento → 400 documentoObrigatorio`, sem)
      else ok(sem.status === 201, `${via}: sem documento → 201 (como hoje)`, sem)
      const so1 = await enviar({ customData: { documents: { rg_foto: IMG } } })
      if (nome === 'sim') ok(so1.status === 400 && so1.body.parametros?.label === 'CNH', `${via}: falta o da tela Documentos → 400 "CNH"`, so1)
      const com = await enviar({ customData: { ...COMPLETO, cargo: 'x' } })
      ok(com.status === 201, `${via}: com os documentos → 201`, com)
      if (com.status === 201) {
        const g = await doc(com.body.registrationId ?? com.body.participant?.id)
        ok(g.docs === (nome === 'nao' ? '' : 'cnh,rg_foto') && (g.custom as any)?.cargo === 'x',
          `${via}: ${nome === 'nao' ? 'documentos DESCARTADOS, resto gravado' : 'documentos gravados'}`, g)
      }
    }
  }

  console.log('\n── edição por link, opção desligada')
  const alvo = await prisma.participant.findFirstOrThrow({ where: { eventId: eventos.nao.id } })
  const t = randomBytes(32).toString('base64url')
  await prisma.participantEditToken.create({ data: { participantId: alvo.id, tokenHash: createHash('sha256').update(t).digest('hex'), expiresAt: new Date(Date.now() + 864e5) } })
  const ed = await post('/api/participants/update', { token: t, documents: { cnh: IMG }, customData: { rg_foto: 'x.jpg', cargo: 'y' } })
  const depois = await doc(alvo.id)
  ok(ed.status === 200 && depois.docs === '' && (depois.custom as any)?.cargo === 'y' && !('rg_foto' in (depois.custom as any)), 'edição não grava documento, grava o resto', [ed, depois])
}

main()
  .catch((e) => { falhas++; console.error(e) })
  .finally(async () => {
    if (!process.env.MANTER) await limpar()
    await prisma.$disconnect()
    if (!process.env.MANTER) console.log(falhas === 0 ? 'TODOS PASSARAM' : `${falhas} FALHA(S)`)
    process.exit(falhas === 0 ? 0 : 1)
  })
