/**
 * Eventos de DEMONSTRAÇÃO (i18n / cliente no Paraguai) — só no banco da demo.
 *
 *   node scripts/demo.js script scripts/demo/seed-eventos-demo.ts
 *
 * Idempotente (upsert por slug). Não apaga nada. Recusa rodar se o banco não
 * for o da demo, mesmo que alguém o chame por fora do demo.js.
 *
 *   feria-demo           termo 1.0-es, aceita documento estrangeiro, e-mail e telefone
 *   feira-demo-pt        termo 1.0 (pt)
 *   feira-demo-legado    sem versão de termo (modal antigo)
 *   feira-demo-encerrada encerrada (tela de erro)
 *   feria-demo-stand     com um stand e link de cadastro (documento estrangeiro)
 *
 * Com DEMO_TOKEN_SAIDA=<arquivo>, grava ali o link de cadastro do stand —
 * nunca na tela. Sem a variável, o token do stand não é (re)gerado.
 */
import { PrismaClient } from '@prisma/client'
import { randomBytes, createHash } from 'crypto'
import { writeFileSync } from 'fs'

function hostDe(url?: string): string {
  try { return new URL(String(url)).hostname } catch { return '' }
}

const endpoint = process.env.DEMO_DB_ENDPOINT || ''
for (const nome of ['DATABASE_URL', 'DIRECT_URL'] as const) {
  const host = hostDe(process.env[nome])
  if (!endpoint || !host.startsWith(endpoint) || /wandering-waterfall|rough-smoke/.test(host)) {
    console.error(`ABORTADO: ${nome} não aponta para o banco da demo. Rode pelo scripts/demo.js.`)
    process.exit(1)
  }
}

const prisma = new PrismaClient()

const dia = 24 * 60 * 60 * 1000
const hoje = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z')

interface Demo {
  slug: string
  name: string
  description: string
  status: string
  startDate: Date
  endDate: Date
  venueName: string
  venueCity: string
  venueState: string
  consentTermVersion: string | null
  allowForeignDocument: boolean
  emailEPhone: boolean
  defaultCountry?: string // ausente = não mexe no que o painel gravou
}

const EVENTOS: Demo[] = [
  {
    slug: 'feria-demo', name: 'Feria Demo 2026', description: 'Evento de demostración',
    status: 'active', startDate: new Date(hoje.getTime() - dia), endDate: new Date(hoje.getTime() + 30 * dia),
    venueName: 'Centro de Convenciones', venueCity: 'Asunción', venueState: 'PY',
    consentTermVersion: '1.0-es', allowForeignDocument: true, emailEPhone: true, defaultCountry: 'PY',
  },
  {
    slug: 'feira-demo-pt', name: 'Feira Demo PT', description: 'Evento de demonstração',
    status: 'active', startDate: new Date(hoje.getTime() - dia), endDate: new Date(hoje.getTime() + 30 * dia),
    venueName: 'Pavilhão Demo', venueCity: 'Porto Alegre', venueState: 'RS',
    consentTermVersion: '1.0', allowForeignDocument: true, emailEPhone: true,
  },
  {
    slug: 'feira-demo-legado', name: 'Feira Demo Legado', description: 'Sem termo versionado',
    status: 'active', startDate: new Date(hoje.getTime() - dia), endDate: new Date(hoje.getTime() + 30 * dia),
    venueName: 'Pavilhão Demo', venueCity: 'Porto Alegre', venueState: 'RS',
    consentTermVersion: null, allowForeignDocument: false, emailEPhone: false,
  },
  {
    slug: 'feira-demo-encerrada', name: 'Feira Demo Encerrada', description: 'Já terminou',
    status: 'completed', startDate: new Date(hoje.getTime() - 40 * dia), endDate: new Date(hoje.getTime() - 30 * dia),
    venueName: 'Pavilhão Demo', venueCity: 'Porto Alegre', venueState: 'RS',
    consentTermVersion: null, allowForeignDocument: false, emailEPhone: false,
  },
  {
    slug: 'feria-demo-stand', name: 'Feria Demo Stands', description: 'Inscripción por stand',
    status: 'active', startDate: new Date(hoje.getTime() - dia), endDate: new Date(hoje.getTime() + 30 * dia),
    venueName: 'Centro de Convenciones', venueCity: 'Asunción', venueState: 'PY',
    consentTermVersion: '1.0-es', allowForeignDocument: true, emailEPhone: true, defaultCountry: 'PY',
  },
]

async function main() {
  for (const d of EVENTOS) {
    const dados = {
      name: d.name, description: d.description, status: d.status, isActive: true, isPublic: true,
      startDate: d.startDate, endDate: d.endDate, maxCapacity: 2000,
      venueName: d.venueName, venueCity: d.venueCity, venueState: d.venueState,
    }
    const ev = await prisma.event.upsert({
      where: { slug: d.slug },
      update: dados,
      create: { ...dados, slug: d.slug, code: d.slug.toUpperCase() },
    })
    const config = {
      requireConsent: true, requireFace: true, autoApprove: false,
      consentTermVersion: d.consentTermVersion, allowForeignDocument: d.allowForeignDocument,
      ...(d.defaultCountry && { defaultCountry: d.defaultCountry }),
    }
    await prisma.eventConfig.upsert({
      where: { eventId: ev.id },
      update: config,
      create: { ...config, eventId: ev.id },
    })
    for (const campo of ['email', 'phone']) {
      const fieldName = `_system_${campo}`
      const existente = await prisma.customField.findFirst({ where: { eventId: ev.id, fieldName } })
      const valores = { active: d.emailEPhone, required: campo === 'phone' && d.emailEPhone }
      if (existente) await prisma.customField.update({ where: { id: existente.id }, data: valores })
      else await prisma.customField.create({
        data: { eventId: ev.id, fieldName, label: campo, type: campo === 'email' ? 'email' : 'tel', ...valores },
      })
    }
    console.log(`ok  ${d.slug}  (termo ${d.consentTermVersion ?? '—'}, status ${d.status})`)
  }

  const saida = process.env.DEMO_TOKEN_SAIDA
  if (saida) {
    const ev = await prisma.event.findUniqueOrThrow({ where: { slug: 'feria-demo-stand' } })
    const stand = (await prisma.stand.findFirst({ where: { eventId: ev.id, code: 'DEMO-01' } })) ??
      (await prisma.stand.create({ data: { eventId: ev.id, name: 'Stand Demo', code: 'DEMO-01', maxRegistrations: 50 } }))
    // Um link por vez: os anteriores gerados por este seed são revogados.
    await prisma.standAccessToken.updateMany({
      where: { standId: stand.id, createdBy: 'seed-demo', revokedAt: null },
      data: { revokedAt: new Date() },
    })
    const token = randomBytes(32).toString('base64url') // mesmo formato de lib/stand-access/tokens.ts
    await prisma.standAccessToken.create({
      data: { standId: stand.id, tokenHash: createHash('sha256').update(token).digest('hex'), scope: 'register', createdBy: 'seed-demo' },
    })
    writeFileSync(saida, token)
    console.log('ok  link de cadastro do stand gravado no arquivo indicado (token não exibido)')
  }
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
