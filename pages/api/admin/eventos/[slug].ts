import { NextApiRequest, NextApiResponse } from 'next'
import { requireAuth, isSuperAdmin } from '../../../../lib/auth'
import { prisma } from '../../../../lib/prisma'
import { visibleParticipantsRelationWhere } from '../../../../lib/participants/visibility'
import { paisPadraoDe } from '../../../../lib/participants/pais-evento'
import { divisaoValida } from '../../../../lib/event/divisoes-pais'


/**
 * API: Buscar e atualizar evento específico (SUPER ADMIN apenas)
 *
 * GET - Buscar evento por slug
 * PATCH - Atualizar evento
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    // Require authentication
    const session = await requireAuth(req, res)

    // Check if super admin
    if (!isSuperAdmin(session)) {
      return res.status(403).json({ error: 'Acesso negado. Apenas Super Admin.' })
    }

    const { slug } = req.query

    if (typeof slug !== 'string') {
      return res.status(400).json({ error: 'Slug inválido' })
    }

    // GET - Buscar evento
    if (req.method === 'GET') {
      const event = await prisma.event.findUnique({
        where: { slug },
        include: {
          eventConfigs: true,
          _count: {
            select: {
              // Contagem de PESSOAS cadastradas (não de vagas ocupadas): quem o
              // gestor do stand excluiu não conta. Ver lib/participants/visibility.
              participants: { where: visibleParticipantsRelationWhere() },
              stands: true,
              admins: true
            }
          }
        }
      })

      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado' })
      }

      return res.status(200).json({ event })
    }

    // PATCH - Atualizar evento
    if (req.method === 'PATCH') {
      const {
        name,
        description,
        startDate,
        endDate,
        // Prazo recomendado de cadastro (orientação, nunca trava). '' ou null
        // limpa o campo e volta ao cálculo automático (startDate - 4 dias).
        registrationDeadline,
        maxCapacity,
        status,
        isActive,
        isPublic,
        // Organizer
        organizerName,
        organizerEmail,
        organizerPhone,
        // Venue
        venueName,
        venueAddress,
        venueCity,
        venueState,
        venueCountry,
        venuePostalCode,
        // EventConfig (customization)
        logoUrl,
        primaryColor,
        secondaryColor,
        accentColor,
        requireConsent,
        requireFace,
        requireDocuments,
        autoApprove,
        // Aceita cadastro com documento estrangeiro (sem CPF) neste evento.
        // Default false no schema: nenhum evento muda sem alguem ligar aqui.
        allowForeignDocument,
        // Pais padrao (documento e telefone do cadastro). '' ou null = Brasil.
        defaultCountry,
        // "Pedir documento no cadastro": true, false ou null (nao definida).
        requestDocuments,
        // Aprovacao pelo responsavel do stand (painel de gestao). Default false:
        // aprovar da acesso fisico, entao delegar e decisao explicita da
        // organizacao. Desligar nao mexe em aprovacoes ja feitas — so o botao
        // do gestor some e /api/stand-approval passa a recusar.
        standApprovalEnabled,
        enableCheckIn,
        enableQRCode,
        successMessage,
        // Texto de conclusao do fluxo por LINK DE STAND. Separado de
        // `successMessage` (que alimenta o fluxo publico /eventos/[slug]):
        // string vazia vira null, para "apagar o texto" significar "voltar ao
        // padrao" em vez de gravar um paragrafo em branco na tela final.
        standSuccessMessage,
        // Política de credenciais e substituições (Fase 7)
        dayResetHour,
        substitutionQuotaEnabled,
        substitutionsPerSlot
      } = req.body

      // Validação server-side da política (nunca confiar no client)
      if (dayResetHour !== undefined) {
        const h = Number(dayResetHour)
        if (!Number.isInteger(h) || h < 0 || h > 23) {
          return res.status(400).json({ error: 'dayResetHour deve ser um inteiro entre 0 e 23' })
        }
      }
      if (substitutionQuotaEnabled !== undefined && typeof substitutionQuotaEnabled !== 'boolean') {
        return res.status(400).json({ error: 'substitutionQuotaEnabled deve ser booleano' })
      }
      if (substitutionsPerSlot !== undefined) {
        const n = Number(substitutionsPerSlot)
        if (!Number.isInteger(n) || n < 0) {
          return res.status(400).json({ error: 'substitutionsPerSlot deve ser um inteiro >= 0' })
        }
      }
      // Os dois interruptores auditados: valor que nao e booleano e erro, nao
      // "ignorado" — senao "false" (string) sairia como sucesso sem mudar nada.
      if (standApprovalEnabled !== undefined && typeof standApprovalEnabled !== 'boolean') {
        return res.status(400).json({ error: 'standApprovalEnabled deve ser booleano' })
      }
      if (allowForeignDocument !== undefined && typeof allowForeignDocument !== 'boolean') {
        return res.status(400).json({ error: 'allowForeignDocument deve ser booleano' })
      }

      if (requestDocuments !== undefined && requestDocuments !== null && typeof requestDocuments !== 'boolean') {
        return res.status(400).json({ error: 'requestDocuments deve ser booleano ou nulo' })
      }

      // Pais desconhecido e erro: gravado, viraria "Brasil" em silencio na leitura.
      if (defaultCountry !== undefined && defaultCountry !== null && defaultCountry !== '' &&
          !paisPadraoDe(defaultCountry)) {
        return res.status(400).json({ error: 'defaultCountry inválido' })
      }

      // Find existing event
      const existingEvent = await prisma.event.findUnique({
        where: { slug },
        include: {
          eventConfigs: true
        }
      })

      if (!existingEvent) {
        return res.status(404).json({ error: 'Evento não encontrado' })
      }

      // Local: so o que MUDOU entra no update. O form manda os quatro sempre, e
      // evento antigo (nulo, ou com valor fora da lista) tem que sair igual de um
      // salvamento feito por outro motivo.
      const local: Partial<Record<'venueName' | 'venueAddress' | 'venueCity' | 'venueState', string | null>> = {}
      for (const [campo, valor] of Object.entries({ venueName, venueAddress, venueCity, venueState })) {
        const c = campo as keyof typeof local
        if (valor !== undefined && (valor || null) !== (existingEvent[c] || null)) local[c] = valor || null
      }
      const paisFinal = defaultCountry !== undefined ? defaultCountry : existingEvent.eventConfigs?.defaultCountry
      if (!divisaoValida(paisFinal, local.venueState)) {
        return res.status(400).json({ error: 'A divisão informada não pertence ao país do evento' })
      }

      // Update event basic info
      // IMPORTANT: Add 12:00:00 to dates to avoid timezone issues
      // When dates are stored as midnight UTC, they can appear as the previous day
      // in timezones west of UTC (like America/Sao_Paulo which is UTC-3)
      const updatedEvent = await prisma.event.update({
        where: { slug },
        data: {
          ...(name && { name }),
          ...(description !== undefined && { description }),
          ...(startDate && { startDate: new Date(`${startDate}T12:00:00Z`) }),
          ...(endDate && { endDate: new Date(`${endDate}T12:00:00Z`) }),
          ...(registrationDeadline !== undefined && {
            registrationDeadline: registrationDeadline
              ? new Date(`${registrationDeadline}T12:00:00Z`)
              : null
          }),
          ...(maxCapacity && { maxCapacity: parseInt(maxCapacity) }),
          ...local,
          ...(status && { status }),
          ...(typeof isActive === 'boolean' && { isActive }),
          ...(typeof isPublic === 'boolean' && { isPublic }),
          // Política de credenciais (Fase 7). Nota: alterar dayResetHour NÃO
          // recalcula locks existentes — slotLockedUntil guarda o instante
          // absoluto calculado na exclusão; o novo horário vale só para as
          // próximas exclusões
          ...(dayResetHour !== undefined && { dayResetHour: Number(dayResetHour) }),
          ...(typeof substitutionQuotaEnabled === 'boolean' && { substitutionQuotaEnabled }),
          ...(substitutionsPerSlot !== undefined && { substitutionsPerSlot: Number(substitutionsPerSlot) }),
          updatedAt: new Date()
        }
      })

      // Mudança de política no meio de um evento precisa ficar rastreável:
      // audit log EVENT_POLICY_CHANGED com valores anteriores e novos
      const policyChanged =
        (dayResetHour !== undefined && Number(dayResetHour) !== existingEvent.dayResetHour) ||
        (typeof substitutionQuotaEnabled === 'boolean' &&
          substitutionQuotaEnabled !== existingEvent.substitutionQuotaEnabled) ||
        (substitutionsPerSlot !== undefined &&
          Number(substitutionsPerSlot) !== existingEvent.substitutionsPerSlot)
      const auditActor = {
        eventId: existingEvent.id,
        entityType: 'event',
        entityId: existingEvent.id,
        actorType: 'admin',
        actorIdentifier: session.user?.email ?? null,
        adminEmail: session.user?.email ?? null,
        ip:
          ((req.headers['x-forwarded-for'] as string) || '').split(',')[0].trim() ||
          req.socket.remoteAddress ||
          null,
        userAgent: (req.headers['user-agent'] as string) ?? null
      }
      if (policyChanged) {
        await prisma.auditLog.create({
          data: {
            ...auditActor,
            action: 'EVENT_POLICY_CHANGED',
            previousData: {
              dayResetHour: existingEvent.dayResetHour,
              substitutionQuotaEnabled: existingEvent.substitutionQuotaEnabled,
              substitutionsPerSlot: existingEvent.substitutionsPerSlot
            },
            newData: {
              dayResetHour: updatedEvent.dayResetHour,
              substitutionQuotaEnabled: updatedEvent.substitutionQuotaEnabled,
              substitutionsPerSlot: updatedEvent.substitutionsPerSlot
            },
            description: `Política de credenciais/substituições do evento ${existingEvent.slug} alterada`,
            severity: 'WARNING'
          }
        })
      }

      // Valores ANTES da escrita, para o audit abaixo. Sem EventConfig, vale o
      // default do schema (false) — que e o que o resto do sistema ja enxerga.
      const flagsAntes = {
        standApprovalEnabled: existingEvent.eventConfigs?.standApprovalEnabled ?? false,
        allowForeignDocument: existingEvent.eventConfigs?.allowForeignDocument ?? false
      }

      // Update or create EventConfig
      if (logoUrl !== undefined || primaryColor || secondaryColor || accentColor ||
          typeof requireConsent === 'boolean' ||
          typeof requireFace === 'boolean' ||
          typeof requireDocuments === 'boolean' ||
          typeof autoApprove === 'boolean' ||
          typeof allowForeignDocument === 'boolean' ||
          defaultCountry !== undefined ||
          requestDocuments !== undefined ||
          typeof standApprovalEnabled === 'boolean' ||
          typeof enableCheckIn === 'boolean' ||
          typeof enableQRCode === 'boolean' ||
          successMessage !== undefined ||
          standSuccessMessage !== undefined) {

        if (existingEvent.eventConfigs) {
          // Update existing config
          await prisma.eventConfig.update({
            where: { eventId: existingEvent.id },
            data: {
              ...(logoUrl !== undefined && { logoUrl: logoUrl || null }),
              ...(primaryColor && { primaryColor }),
              ...(secondaryColor && { secondaryColor }),
              ...(accentColor && { accentColor }),
              ...(typeof requireConsent === 'boolean' && { requireConsent }),
              ...(typeof requireFace === 'boolean' && { requireFace }),
              ...(typeof requireDocuments === 'boolean' && { requireDocuments }),
              ...(typeof autoApprove === 'boolean' && { autoApprove }),
              ...(typeof allowForeignDocument === 'boolean' && { allowForeignDocument }),
              ...(defaultCountry !== undefined && { defaultCountry: defaultCountry || null }),
              ...(requestDocuments !== undefined && { requestDocuments }),
              ...(typeof standApprovalEnabled === 'boolean' && { standApprovalEnabled }),
              ...(typeof enableCheckIn === 'boolean' && { enableCheckIn }),
              ...(typeof enableQRCode === 'boolean' && { enableQRCode }),
              ...(successMessage !== undefined && { successMessage }),
              ...(standSuccessMessage !== undefined && {
                standSuccessMessage: standSuccessMessage || null
              }),
              updatedAt: new Date()
            }
          })
        } else {
          // Create new config
          await prisma.eventConfig.create({
            data: {
              eventId: existingEvent.id,
              ...(logoUrl && { logoUrl }),
              primaryColor: primaryColor || '#8B5CF6',
              secondaryColor: secondaryColor || '#EC4899',
              accentColor: accentColor || '#F59E0B',
              requireConsent: requireConsent !== undefined ? requireConsent : true,
              requireFace: requireFace !== undefined ? requireFace : true,
              requireDocuments: requireDocuments !== undefined ? requireDocuments : false,
              autoApprove: autoApprove !== undefined ? autoApprove : false,
              allowForeignDocument: allowForeignDocument === true,
              defaultCountry: defaultCountry || null,
              requestDocuments: requestDocuments ?? null,
              standApprovalEnabled: standApprovalEnabled === true,
              enableCheckIn: enableCheckIn !== undefined ? enableCheckIn : true,
              enableQRCode: enableQRCode !== undefined ? enableQRCode : true,
              // Sem default: evento novo nasce com a tela final padrao.
              ...(standSuccessMessage ? { standSuccessMessage } : {})
            }
          })
        }
      }

      // Interruptores que mudam QUEM aprova e QUEM pode se cadastrar: cada
      // mudanca de valor vira uma linha EVENT_CONFIG_CHANGED (quem, quando, de
      // onde, antes/depois). O form manda os dois sempre, entao so registra o
      // que de fato mudou.
      const ROTULOS = {
        standApprovalEnabled: 'Aprovação pelo responsável do stand',
        allowForeignDocument: 'Aceitar documento estrangeiro'
      } as const
      const pedidos = { standApprovalEnabled, allowForeignDocument }
      for (const campo of Object.keys(ROTULOS) as (keyof typeof ROTULOS)[]) {
        const novo = pedidos[campo]
        if (typeof novo !== 'boolean' || novo === flagsAntes[campo]) continue
        await prisma.auditLog.create({
          data: {
            ...auditActor,
            action: 'EVENT_CONFIG_CHANGED',
            previousData: { [campo]: flagsAntes[campo] },
            newData: { [campo]: novo },
            description:
              `"${ROTULOS[campo]}" ${novo ? 'LIGADA' : 'DESLIGADA'} no evento ` +
              `${existingEvent.slug} por ${session.user?.email ?? 'admin desconhecido'}`,
            severity: 'WARNING'
          }
        })
      }

      const docAntes = existingEvent.eventConfigs?.requestDocuments ?? null
      if (requestDocuments !== undefined && requestDocuments !== docAntes) {
        const nome = (v: boolean | null) => (v === true ? 'Sim' : v === false ? 'Não' : 'não definida')
        await prisma.auditLog.create({
          data: {
            ...auditActor,
            action: 'EVENT_CONFIG_CHANGED',
            previousData: { requestDocuments: docAntes },
            newData: { requestDocuments },
            description:
              `"Pedir documento no cadastro" de ${existingEvent.slug} alterada de ${nome(docAntes)} para ` +
              `${nome(requestDocuments)} por ${session.user?.email ?? 'admin desconhecido'}`,
            severity: 'WARNING'
          }
        })
      }

      const paisAntes = existingEvent.eventConfigs?.defaultCountry ?? null
      if (defaultCountry !== undefined && (defaultCountry || null) !== paisAntes) {
        await prisma.auditLog.create({
          data: {
            ...auditActor,
            action: 'EVENT_CONFIG_CHANGED',
            previousData: { defaultCountry: paisAntes },
            newData: { defaultCountry: defaultCountry || null },
            description:
              `País padrão do evento ${existingEvent.slug} alterado de ${paisAntes ?? 'Brasil'} para ` +
              `${defaultCountry || 'Brasil'} por ${session.user?.email ?? 'admin desconhecido'}`,
            severity: 'WARNING'
          }
        })
      }

      // Fetch updated event with all relations
      const finalEvent = await prisma.event.findUnique({
        where: { slug },
        include: {
          eventConfigs: true
        }
      })

      return res.status(200).json({
        success: true,
        event: finalEvent,
        message: 'Evento atualizado com sucesso'
      })
    }

    // DELETE - Excluir evento
    if (req.method === 'DELETE') {
      const event = await prisma.event.findUnique({ where: { slug } })
      if (!event) return res.status(404).json({ error: 'Evento não encontrado' })

      await prisma.event.delete({ where: { slug } })

      return res.status(200).json({ success: true, message: 'Evento excluído com sucesso' })
    }

    return res.status(405).json({ error: 'Método não permitido' })
  } catch (error: any) {
    console.error('Error in /api/admin/eventos/[slug]:', error)

    if (error.message === 'Não autenticado') {
      return res.status(401).json({ error: 'Não autenticado' })
    }

    return res.status(500).json({
      error: 'Erro ao processar requisição',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
}
