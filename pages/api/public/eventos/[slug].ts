import { NextApiRequest, NextApiResponse } from 'next'
import { prisma } from '../../../../lib/prisma'
import { renderConsent, buildConsentVars, isConsentVersionValid } from '../../../../lib/consent'
import { paisPadraoDe } from '../../../../lib/participants/pais-evento'

/**
 * API PÚBLICA: Buscar configurações de um evento
 * Não requer autenticação - usado no formulário público de cadastro
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Método não permitido' })
    }

    const { slug } = req.query

    if (!slug || typeof slug !== 'string') {
      return res.status(400).json({ error: 'Slug do evento é obrigatório' })
    }

    // Fetch event with config
    const event = await prisma.event.findUnique({
      where: { slug },
      include: {
        eventConfigs: true,
        _count: {
          select: {
            participants: {
              where: {
                isDeleted: false
              }
            }
          }
        }
      }
    })

    if (!event) {
      return res.status(404).json({ error: 'Evento não encontrado' })
    }

    // Eventos com stands reais usam acesso delegado: o cadastro público é
    // desativado e passa a ocorrer apenas via link do responsável do stand
    // (SPEC acesso-por-stand). Stands auto-criados por campos com limite não
    // contam — são um mecanismo de capacidade, não expositores.
    const realStandCount = await prisma.stand.count({
      where: {
        eventId: event.id,
        isActive: true,
        OR: [
          { description: null },
          { NOT: { description: { contains: 'Auto-criado pelo campo:' } } }
        ]
      }
    })

    // Termo versionado (LGPD): se o evento ativou uma versão existente, renderiza
    // o corpo (repo) com as variáveis do evento. null = fluxo de consentimento antigo.
    const activeTermVersion = isConsentVersionValid(event.eventConfigs?.consentTermVersion)
      ? event.eventConfigs!.consentTermVersion!
      : null
    const consentTerm = activeTermVersion
      ? renderConsent(activeTermVersion, buildConsentVars(event, undefined, activeTermVersion))
      : null

    // Return public event data
    return res.status(200).json({
      success: true,
      event: {
        id: event.id,
        slug: event.slug,
        name: event.name,
        code: event.code,
        description: event.description,
        startDate: event.startDate,
        endDate: event.endDate,
        maxCapacity: event.maxCapacity,
        currentCount: event._count.participants,
        status: event.status,
        isActive: event.isActive,
        isPublic: event.isPublic,
        delegatedStandAccess: realStandCount > 0,
        organizerName: event.organizerName,
        organizerEmail: event.organizerEmail,
        organizerPhone: event.organizerPhone,
        venueName: event.venueName,
        venueAddress: event.venueAddress,
        venueCity: event.venueCity,
        venueState: event.venueState,
        config: {
          logoUrl: event.eventConfigs?.logoUrl,
          primaryColor: event.eventConfigs?.primaryColor || '#8B5CF6',
          secondaryColor: event.eventConfigs?.secondaryColor || '#EC4899',
          accentColor: event.eventConfigs?.accentColor || '#F59E0B',
          welcomeMessage: event.eventConfigs?.welcomeMessage,
          successMessage: event.eventConfigs?.successMessage?.includes('Aguardamos')
            ? 'Cadastro realizado com sucesso! Retire sua credencial na secretaria.'
            : (event.eventConfigs?.successMessage || 'Cadastro realizado com sucesso! Retire sua credencial na secretaria.'),
          // true quando o texto acima é o PADRÃO em português, e não um texto que
          // o organizador escreveu. A página fora do pt usa o padrão do idioma.
          successMessageIsDefault:
            !event.eventConfigs?.successMessage || event.eventConfigs.successMessage.includes('Aguardamos'),
          consentText: event.eventConfigs?.consentText,
          // Termo versionado (ativo só se o evento apontou uma versão válida)
          consentTermVersion: activeTermVersion,
          consentTerm,
          // null = Brasil. Muda documento e telefone do formulário.
          defaultCountry: paisPadraoDe(event.eventConfigs?.defaultCountry),
          requireConsent: event.eventConfigs?.requireConsent !== false,
          requireFace: event.eventConfigs?.requireFace !== false,
          requireDocuments: event.eventConfigs?.requireDocuments || false,
          autoApprove: event.eventConfigs?.autoApprove || false,
          enableCheckIn: event.eventConfigs?.enableCheckIn !== false,
          enableQRCode: event.eventConfigs?.enableQRCode !== false
        }
      }
    })
  } catch (error) {
    console.error('Error fetching event config:', error)
    return res.status(500).json({ error: 'Erro ao buscar evento' })
  }
}
