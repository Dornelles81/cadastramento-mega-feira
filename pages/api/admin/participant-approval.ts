import { NextApiRequest, NextApiResponse } from 'next'
import type { Session } from 'next-auth'
import EvolutionClient from '../../../lib/whatsapp/evolution-client'
import { mensagemDeAprovacao } from '../../../lib/whatsapp/mensagem-aprovacao'
import { localeDoEvento, type Locale } from '../../../i18n/config'
import { prisma } from '../../../lib/prisma'
import { withApiAuth, ADMIN_ROLES, hasEventPermission } from '../../../lib/api-auth'
import { aplicarAprovacao, atorDaSessao, CODIGO_FALHA, MENSAGEM_FALHA } from '../../../lib/participants/approval'


/**
 * Aprovar/rejeitar um participante. É ESTE o endpoint que o painel usa
 * (app/admin/eventos/[slug]/page.tsx) — não o approve-participant.ts, que é o
 * gêmeo sem consumidor.
 *
 * ── AUTORIZAÇÃO ────────────────────────────────────────────────────────────
 * Até 04/09/2026 exigia só `getSession`: qualquer sessão autenticada, de
 * qualquer role — inclusive o OPERATOR da portaria — aprovava ou rejeitava
 * qualquer participante de qualquer evento. Não era exposição de leitura: num
 * evento com `requiresApprovalForAccess`, aprovar é o que libera a pessoa no
 * portão E dispara o fan-out da biometria para os terminais. Uma aprovação
 * indevida empurra o rosto de alguém para as catracas.
 *
 * Agora: ADMIN_ROLES + `canApprove` no evento DO PARTICIPANTE.
 */
async function handler(req: NextApiRequest, res: NextApiResponse, session: Session) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const { participantId, action, reason, notes } = req.body

  if (!participantId || !action) {
    return res.status(400).json({ error: 'Missing required fields', codigo: 'dadosIncompletos' })
  }

  if (!['approve', 'reject'].includes(action)) {
    return res.status(400).json({ error: 'Invalid action', codigo: 'acaoInvalida' })
  }

  try {
    // Get current participant
    const participant = await prisma.participant.findUnique({
      where: { id: participantId }
    })

    if (!participant) {
      return res.status(404).json({ error: 'Participant not found', codigo: 'participanteNaoEncontrado' })
    }

    // Permissão no evento DO PARTICIPANTE, antes de qualquer escrita.
    // `hasEventPermission` casa por id ou slug, então o `eventId` que já está em
    // mãos basta — não é preciso resolver o slug. `Participant.eventId` é
    // nullable no schema; o sentinela não casa com vínculo nenhum, então
    // SUPER_ADMIN passa (a função devolve true antes de olhar eventos) e as
    // demais roles são recusadas, que é o lado seguro para um registro órfão.
    if (!hasEventPermission(session, participant.eventId ?? '__participante_sem_evento__', 'canApprove')) {
      return res.status(403).json({
        error: 'Sem permissão para aprovar ou rejeitar participantes deste evento',
        codigo: 'semPermissaoAprovar'
      })
    }

    // Estado + fan-out + logs num lugar só (lib/participants/approval). O ator
    // sai da SESSÃO — antes esta linha gravava a string 'admin' fixa, com a
    // sessão já em mãos logo acima.
    const resultado = await aplicarAprovacao({
      participantId,
      acao: action,
      ator: atorDaSessao(session),
      motivo: reason ?? null,
      notas: notes ?? null,
      ip: req.headers['x-forwarded-for']?.toString() || req.socket.remoteAddress || null
    })
    if (!resultado) {
      return res.status(404).json({ error: 'Participant not found', codigo: 'participanteNaoEncontrado' })
    }
    if (!resultado.ok) {
      // Recusa por regra (ex.: sem biometria): nada foi gravado.
      return res.status(422).json({
        error: MENSAGEM_FALHA[resultado.falha],
        falha: resultado.falha,
        codigo: CODIGO_FALHA[resultado.falha]
      })
    }
    const previousStatus = resultado.statusAnterior
    const newStatus = resultado.statusNovo
    const updatedParticipant = await prisma.participant.findUnique({
      where: { id: participantId }
    })

    // approvalLog e auditLog são gravados por `aplicarAprovacao`, com o ator
    // real — não repetir aqui, senão cada aprovação produz dois registros e a
    // correção do ator valeria só para metade deles.

    // Send WhatsApp notification on approval
    let whatsappSent = false
    let whatsappError = null

    if (action === 'approve' && participant.phone) {
      try {
        console.log('Sending WhatsApp approval notification to:', participant.phone)

        // Get WhatsApp message template from config
        const textConfig = await prisma.customField.findFirst({
          where: { fieldName: '_text_whatsapp_approval' }
        })

        // Get event info for message
        let eventName = 'Mega Feira'
        let eventStart: Date | null = null
        let idioma: Locale = 'pt' // sem tela: vale o país padrão do evento
        if (participant.eventId) {
          const event = await prisma.event.findUnique({
            where: { id: participant.eventId },
            select: { name: true, startDate: true, eventConfigs: { select: { defaultCountry: true } } }
          })
          if (event) {
            eventName = event.name
            eventStart = event.startDate
            idioma = localeDoEvento(event.eventConfigs?.defaultCountry)
          }
        }

        const message = mensagemDeAprovacao(idioma, textConfig?.label, {
          name: participant.name,
          cpf: participant.cpf,
          email: participant.email,
          phone: participant.phone,
          eventName,
          eventStart
        })

        // Send via Evolution API
        const evolutionClient = new EvolutionClient()
        const sendResult = await evolutionClient.sendTextMessage({
          phone: participant.phone,
          message: message
        })

        if (sendResult.success) {
          whatsappSent = true
          console.log('WhatsApp notification sent successfully:', sendResult.messageId)
        } else {
          whatsappError = sendResult.error
          console.error('WhatsApp notification failed:', sendResult.error)
        }
      } catch (whatsappErr: any) {
        whatsappError = whatsappErr.message
        console.error('Error sending WhatsApp notification:', whatsappErr)
      }
    }

    res.status(200).json({
      success: true,
      participant: updatedParticipant,
      message: `Participant ${action === 'approve' ? 'approved' : 'rejected'} successfully`,
      whatsappSent: whatsappSent,
      whatsappError: whatsappError
    })

  } catch (error: any) {
    console.error('Error updating participant approval:', error?.message, error?.code, error?.meta)
    res.status(500).json({
      error: 'Erro ao aprovar participante',
      codigo: 'erroAprovar',
      details: error.message,
      code: error.code
    })
  }
}

// 401 sem sessão, 403 fora de ADMIN_ROLES (SUPER_ADMIN, ADMIN, EVENT_ADMIN).
export default withApiAuth(handler, { roles: ADMIN_ROLES })
