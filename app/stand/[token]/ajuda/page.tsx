import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { prisma } from '../../../../lib/prisma'
import { checkRateLimit } from '../../../../lib/rate-limit'
import { validateStandToken } from '../../../../lib/stand-access/validate'

// Página de ajuda do painel do responsável: mesma validação de token do
// painel; nenhum dado de participantes nem de outros stands é exposto.

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const t = await getTranslations('Stand.meta')
  return { title: t('ajuda'), robots: { index: false, follow: false } }
}

const NAVY = '#1E3A5F'
const TEAL = '#2DD4BF'

function Section({
  icon,
  title,
  children
}: {
  icon: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="bg-white rounded-2xl shadow p-6">
      <h2 className="text-lg font-bold text-gray-900 mb-2">
        <span className="mr-2">{icon}</span>
        {title}
      </h2>
      <div className="text-sm text-gray-700 leading-relaxed space-y-3">{children}</div>
    </section>
  )
}

export default async function StandAjudaPage({
  params
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const tStand = await getTranslations('Stand')
  const t = await getTranslations('StandAjuda')
  const negrito = { strong: (c: React.ReactNode) => <strong>{c}</strong> }

  const hdrs = await headers()
  const ip = (hdrs.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
  if (!checkRateLimit(`stand-panel:${ip}`, 30, 60_000)) {
    return (
      <main className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow p-8 max-w-md text-center">
          <h1 className="text-xl font-bold text-gray-900 mb-2">{tStand('muitasTentativas.titulo')}</h1>
          <p className="text-gray-600">{tStand('muitasTentativas.texto')}</p>
        </div>
      </main>
    )
  }

  const access = await validateStandToken(token)
  if (!access) notFound()

  const event = access.event.id
    ? await prisma.event.findUnique({
        where: { id: access.event.id },
        select: { dayResetHour: true, substitutionQuotaEnabled: true, substitutionsPerSlot: true }
      })
    : null
  const resetHour = String(event?.dayResetHour ?? 4)
  const quotaEnabled = !!event?.substitutionQuotaEnabled
  const quotaTotal = access.stand.maxRegistrations * (event?.substitutionsPerSlot ?? 1)

  return (
    <main className="min-h-screen bg-gray-50">
      <header style={{ backgroundColor: NAVY }} className="px-4 py-6">
        <div className="max-w-3xl mx-auto">
          <p style={{ color: TEAL }} className="text-sm font-semibold">
            {access.event.name}
          </p>
          <h1 className="text-2xl font-bold text-white mt-1">
            {t('titulo')}
          </h1>
          <p className="text-sm text-gray-300 mt-1">{access.stand.name}</p>
        </div>
      </header>

      <div className="max-w-3xl mx-auto p-4 space-y-4">
        <Section icon="🔑" title={t('link.titulo')}>
          <p>
            {t.rich('link.p1', negrito)}
          </p>
          <p>
            {t('link.p2')}
          </p>
        </Section>

        <Section icon="✅" title={t('equipe.titulo')}>
          <p>
            {t.rich('equipe.p1', negrito)}
          </p>
        </Section>

        <Section icon="📊" title={t('vagas.titulo')}>
          <p>
            {t('vagas.p1')}
          </p>
        </Section>

        <Section icon="🔄" title={t('troca.titulo')}>
          <p>
            {t.rich('troca.p1', negrito)}
          </p>
          <p>
            {t.rich('troca.p2', { ...negrito, hora: resetHour })}
          </p>
          <blockquote
            className="border-l-4 pl-4 py-2 bg-gray-50 rounded-r-lg text-gray-600"
            style={{ borderColor: TEAL }}
          >
            {t('troca.porque')}
          </blockquote>
        </Section>

        {quotaEnabled && (
          <Section icon="📌" title={t('limite.titulo')}>
            <p>
              {t.rich('limite.p1', { ...negrito, total: String(quotaTotal) })}
            </p>
          </Section>
        )}

        <Section icon="🔒" title={t('privacidade.titulo')}>
          <p>
            {t('privacidade.p1')}
          </p>
        </Section>

        <Section icon="💬" title={t('ajuda.titulo')}>
          <p>
            {t('ajuda.p1')}
          </p>
        </Section>

        <Link
          href={`/stand/${token}`}
          style={{ backgroundColor: TEAL, color: NAVY }}
          className="block w-full text-center px-6 py-3 rounded-xl font-bold hover:opacity-90 transition-opacity"
        >
          ← {tStand('voltarPainel')}
        </Link>

        <p className="text-xs text-gray-400 text-center pb-6">
          {tStand('rodape')}
        </p>
      </div>
    </main>
  )
}
