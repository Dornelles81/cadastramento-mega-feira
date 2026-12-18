import type { NextApiRequest, NextApiResponse } from 'next'
import { prisma } from '../../../lib/prisma'
import { prepararFotoNova, propagarFotoNova } from '../../../lib/participants/foto-nova'
import { rateLimitOrReject, getClientIp } from '../../../lib/rate-limit'
import { validateEditToken, auditSelfUpdate } from '../../../lib/participant-edit/validate'
import { encryptDocuments } from '../../../lib/documents'
import { aplicarOpcaoDocumento, configuracaoDeDocumentos } from '../../../lib/event/documentos-cadastro'
import { paisPadraoDe } from '../../../lib/participants/pais-evento'
import { lerTelefoneEstrangeiro, prepararTelefone } from '../../../lib/participants/telefone-internacional'

/**
 * POST /api/participants/update
 * Body: { token, name?, email?, phone?, faceImage?, faceData?, customData?, documents? }
 *
 * Atualização self-service do PRÓPRIO cadastro. O participantId vem
 * EXCLUSIVAMENTE do token validado no servidor — qualquer `id` no body é
 * IGNORADO (fecha o buraco original). Auditoria PARTICIPANT_SELF_UPDATE com
 * throttle.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (!rateLimitOrReject(req, res, 'participants-update', 10, 10 * 60 * 1000)) {
    return
  }

  try {
    const { token, name, email, phone, faceImage, faceData, customData, documents } = req.body

    if (!token || typeof token !== 'string') {
      return res.status(401).json({ error: 'Token de edição obrigatório', codigo: 'tokenEdicaoObrigatorio' })
    }

    const access = await validateEditToken(token)
    if (!access) {
      return res.status(401).json({ error: 'Link de edição inválido ou expirado', codigo: 'linkEdicaoInvalido' })
    }

    // participantId SÓ do token; o `id` do body é ignorado de propósito
    const participantId = access.participant.id

    const existing = await prisma.participant.findUnique({
      where: { id: participantId },
      include: { event: { select: { eventConfigs: { select: { defaultCountry: true, requestDocuments: true } } } } }
    })
    if (!existing) {
      return res.status(404).json({ error: 'Participant not found', codigo: 'participanteNaoEncontrado' })
    }

    const updateData: any = {}
    if (name) updateData.name = name
    if (email !== undefined) updateData.email = email
    if (phone !== undefined) {
      // Este endpoint gravava o telefone EXATAMENTE como chegou — sem validar e
      // sem normalizar. É dele que vêm os registros com '+' e espaço no banco,
      // e era o último lugar onde o formato podia entrar torto depois de a
      // correção fechar o cadastro. Mesma regra dos outros dois caminhos.
      // Código do país vale se o evento tem país padrão — ou se o telefone já
      // gravado é estrangeiro, para a pessoa não ficar presa caso o evento
      // volte a "Brasil" depois do cadastro dela.
      const aceitaExterior =
        paisPadraoDe(existing.event?.eventConfigs?.defaultCountry) !== null ||
        lerTelefoneEstrangeiro(existing.phone) !== null
      const telefone = prepararTelefone(phone, aceitaExterior)
      if (!telefone.ok) {
        return res.status(400).json({ error: 'Invalid phone', codigo: telefone.codigo, message: telefone.mensagem })
      }
      updateData.phone = telefone.telefone
    }

    // Foto: cifrada, com barreira de tamanho, faceVersion e métricas da captura
    // — tudo em lib/participants/foto-nova, o mesmo caminho do balcão.
    // As métricas só entram quando a FOTO mudou: gravá-las num update que só
    // mexeu no telefone deixaria bbox e pose descrevendo outra imagem.
    let faceChanged = false
    if (faceImage) {
      const foto = prepararFotoNova(faceImage, faceData)
      if (!foto.ok) {
        return res.status(foto.status).json(foto.body)
      }
      Object.assign(updateData, foto.data)
      faceChanged = true
    }
    if (faceData && typeof faceData.faceInterocularPx === 'number') {
      updateData.faceInterocularPx = faceData.faceInterocularPx
    }
    // "Pedir documento no cadastro" desligada: a edição também não grava
    // documento novo. Ligada ou não definida: como sempre foi (a edição não
    // reenvia o que já foi entregue, então não há o que cobrar aqui).
    const desligada = existing.event?.eventConfigs?.requestDocuments === false
    if (customData) {
      const recebido = desligada && existing.eventId
        ? (aplicarOpcaoDocumento(false, customData, (await configuracaoDeDocumentos(prisma, existing.eventId)).campos, []) as { customData: Record<string, any> }).customData
        : customData
      updateData.customData = { ...((existing.customData as any) || {}), ...recebido }
    }
    if (documents && !desligada) {
      // merge existentes (já cifrados) + novos (em claro) → encryptDocuments é
      // idempotente: cifra só os novos, mantém os existentes. Também migra
      // oportunisticamente docs legados em claro deste participante.
      updateData.documents = encryptDocuments({ ...((existing.documents as any) || {}), ...documents })
    }
    updateData.updatedAt = new Date()

    const updated = await prisma.participant.update({
      where: { id: participantId },
      data: updateData
    })

    // F5: re-captura → re-empurra a face nova p/ os terminais (imediato).
    // O porquê das duas chamadas está em lib/participants/foto-nova.
    if (faceChanged) {
      await propagarFotoNova(existing.eventId, participantId)
    }

    await auditSelfUpdate(access, {
      ip: getClientIp(req),
      userAgent: (req.headers['user-agent'] as string) ?? null
    })

    return res.status(200).json({
      success: true,
      message: 'Cadastro atualizado com sucesso!',
      participant: { id: updated.id, name: updated.name }
    })
  } catch (error) {
    console.error('Error updating participant (self):', error)
    return res.status(500).json({ error: 'Internal server error', codigo: 'erroAoAtualizar', message: 'Erro ao atualizar cadastro' })
  }
}
