/**
 * Eventos de TESTE em português — só no banco da demo.
 *
 *   node scripts/demo.js script scripts/demo/seed-eventos-demo.ts
 *
 * Idempotente (upsert por slug). Não apaga nada. Recusa rodar se o banco não
 * for o da demo, mesmo que alguém o chame por fora do demo.js.
 *
 *   feira-demo-pt        termo 1.0 (pt)
 *   feira-demo-legado    sem versão de termo (modal antigo)
 *   feira-demo-encerrada encerrada (tela de erro)
 *
 * Só eventos de TESTE em português. Os da apresentação (feria-demo e
 * feria-demo-stand) vêm de scripts/demo/preparar-apresentacao.ts, e os links e a
 * conta de administrador, de scripts/demo/gerar-acesso.ts.
 */
import { PrismaClient } from '@prisma/client'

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
}

const EVENTOS: Demo[] = [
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

}

main()
  .catch((e) => { console.error(e); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
