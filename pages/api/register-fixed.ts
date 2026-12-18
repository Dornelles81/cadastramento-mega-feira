import type { NextApiRequest, NextApiResponse } from 'next'
import { prisma } from '../../lib/prisma'
import Joi from 'joi'
import { encryptString } from '../../lib/crypto'
import { faceVersionOf } from '../../lib/face/version'
import { checkFaceSize, FACE_TOO_LARGE_MESSAGE } from '../../lib/face/size-limit'
import { faceMetricsForPrisma } from '../../lib/face/metrics'
import { respostaCpfDuplicado } from '../../lib/participants/cpf-duplicado'
// Terceira copia do isValidCPF vivia aqui. Agora e a mesma de todo mundo.
import { eventoAceitaDocumentoEstrangeiro, resolverIdentidade } from '../../lib/participants/documento'
import { paisPadraoDe } from '../../lib/participants/pais-evento'
import { prepararTelefone } from '../../lib/participants/telefone-internacional'
import { rateLimitOrReject } from '../../lib/rate-limit'
import { onBecameEligible } from '../../lib/agent/sync-enqueue'
import { resolveConsentStamp, ConsentVersionMismatch } from '../../lib/consent'
import { encryptDocuments } from '../../lib/documents'
import { aplicarOpcaoDocumento, configuracaoDeDocumentos } from '../../lib/event/documentos-cadastro'

// Simplified validation schema
const registrationSchema = Joi.object({
  name: Joi.string().min(2).max(100).required(),
  // CPF, OU o número do documento quando `documentType` vem junto — só em evento
  // com país padrão (ver o ponto de validação da identidade, abaixo).
  cpf: Joi.string().required(),
  documentType: Joi.string().allow('', null).optional(),
  documentCountry: Joi.string().allow('', null).optional(),
  email: Joi.string().email().allow('', null).optional(),
  // Formato do telefone: ver a checagem logo após o schema. Aqui só o tipo —
  // `min(10)` contava caracteres da máscara e respondia em inglês.
  phone: Joi.string().allow('', null).optional(), // Make phone optional
  eventCode: Joi.string().allow('', null).optional().default('MEGA-FEIRA-2025'), // Optional with default
  standCode: Joi.string().allow('', null).optional(), // Stand code for registration limit control
  faceImage: Joi.string().allow('', null).optional(), // Optional - depends on event config
  faceData: Joi.object().allow(null).optional(), // Azure Face API data
  consent: Joi.boolean().valid(true).required(),
  consentTermVersion: Joi.string().allow('', null).optional(), // versão do termo exibida ao usuário (eco p/ checagem de corrida)
  customData: Joi.object().optional() // Allow any custom fields
})

// Simplified CPF validation


export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // Rate limit: 10 cadastros por IP a cada 10 minutos
  if (!rateLimitOrReject(req, res, 'register', 10, 10 * 60 * 1000)) {
    return
  }

  try {
    // Validate input (não logar o body: contém CPF e imagem facial)
    const { error, value } = registrationSchema.validate(req.body)
    if (error) {
      console.log('❌ Validation failed:', error.details[0].message)
      return res.status(400).json({ 
        error: 'Validation failed', 
        codigo: 'dadosInvalidos',
        message: error.details[0].message 
      })
    }

    const { name, cpf, documentType, documentCountry, email, phone, standCode, faceImage, faceData, consent, consentTermVersion, customData } = value

    // Get eventCode from customData if it exists, otherwise use default
    const eventCodeOrSlug = customData?.eventCode || customData?.evento || value.eventCode || 'MEGA-FEIRA-2025'
    console.log('🎯 Event code/slug:', eventCodeOrSlug)

    // Find event - try by slug first (lowercase), then by code (uppercase)
    // This supports both formats: 'expofest-2026' (slug) and 'EXPOFEST-2026' (code)
    let event = await prisma.event.findUnique({
      where: { slug: eventCodeOrSlug.toLowerCase() },
      include: { eventConfigs: true }
    })

    // If not found by slug, try by code (case-insensitive for backward compatibility)
    if (!event) {
      event = await prisma.event.findFirst({
        where: { code: { equals: eventCodeOrSlug, mode: 'insensitive' } },
        include: { eventConfigs: true }
      })
    }

    if (!event) {
      console.log('❌ Event not found:', eventCodeOrSlug)
      return res.status(400).json({
        error: 'Event not found',
        codigo: 'eventoNaoEncontrado',
        message: 'Evento não encontrado'
      })
    }

    console.log('✅ Event found:', event.name, '(ID:', event.id, ')')

    const paisPadrao = paisPadraoDe(event.eventConfigs?.defaultCountry)

    // Telefone: mesma regra do link do stand (lib/participants/telefone.ts).
    // Vazio passa — o "obrigatório" é do formulário, por evento. Esta página é
    // a pública: sem esta linha, o buraco continuaria aberto de um lado só.
    // Vem depois do evento porque é ele que diz se +595/+54 valem.
    const telefone = prepararTelefone(phone, paisPadrao !== null)
    if (!telefone.ok) {
      return res.status(400).json({ error: 'Invalid phone', codigo: telefone.codigo, message: telefone.mensagem })
    }

    // Check if face capture is required for this event
    const requireFace = (event as any).eventConfigs?.requireFace !== false
    console.log('📷 requireFace:', requireFace)

    if (requireFace && !value.faceImage) {
      return res.status(400).json({
        error: 'Validation failed',
        codigo: 'fotoObrigatoria',
        message: 'Foto facial é obrigatória para este evento'
      })
    }

    // SPEC acesso-por-stand: stand real nunca é aceito do client — cadastro
    // vinculado a stand acontece só via /api/stand-registration (token).
    // Aqui permanece apenas o mecanismo de campos select com limite de vagas
    // (stands auto-criados), que gera o código no servidor a partir do campo.
    void standCode // aceito no schema por compatibilidade, mas ignorado
    let finalStandCode: string | undefined

    // Load custom fields to check for fields with limits
    let customFields: any[] = []
    let fieldWithLimits: any = null

    try {
      customFields = await prisma.customField.findMany({
        where: { active: true, type: 'select' }
      })

      // Check if there's a field with limits in customData
      if (!finalStandCode && customData) {
        for (const field of customFields) {
          const fieldValue = customData[field.fieldName]

          // Check if this field has limits enabled
          if (fieldValue && field.validation && typeof field.validation === 'object') {
            const validation = field.validation as any
            if (validation.hasLimits && validation.optionLimits && validation.optionLimits[fieldValue]) {
              // Generate stand code from field name and selected option
              finalStandCode = `${field.fieldName}_${fieldValue}`.toUpperCase().replace(/[^A-Z0-9_]/g, '_')
              fieldWithLimits = field
              console.log('🏪 Stand code generated from field:', field.fieldName, '=', fieldValue, '->', finalStandCode)
              break
            }
          }
        }
      }

      // Also check if current finalStandCode matches a field with limits
      if (finalStandCode && !fieldWithLimits && customData) {
        for (const field of customFields) {
          const fieldValue = customData[field.fieldName]
          if (fieldValue && field.validation && typeof field.validation === 'object') {
            const validation = field.validation as any
            if (validation.hasLimits && validation.optionLimits) {
              fieldWithLimits = field
              break
            }
          }
        }
      }
    } catch (fieldError) {
      console.error('Error loading custom fields:', fieldError)
    }

    // Normalize stand code to uppercase for consistent matching
    if (finalStandCode) {
      finalStandCode = finalStandCode.toUpperCase()
    }

    console.log('🏪 Final stand code:', finalStandCode)

    // Identidade (não logar: dado pessoal). Mesma regra do link do stand, com UMA
    // diferença: aqui o documento estrangeiro só vale em evento com país padrão.
    // `allowForeignDocument` sozinho continua sendo só do link do stand — os
    // eventos que já o usam têm a página pública exatamente como era.
    const identidade = resolverIdentidade(
      { cpf, documentType, documentCountry },
      paisPadrao !== null && eventoAceitaDocumentoEstrangeiro(event.eventConfigs)
    )
    if (!identidade.ok) {
      console.log('❌ Invalid identity:', identidade.error)
      return res.status(400).json({
        error: identidade.error, codigo: identidade.codigo, message: identidade.message
      })
    }
    const cleanCPF = identidade.identidade

    // ── DUPLICIDADE: só cadastro ATIVO bloqueia ───────────────────────────────
    // Antes, qualquer linha do CPF no evento bloqueava — inclusive uma `removed`,
    // que prendia a pessoa num 409 que ninguém conseguia destravar.
    //
    // ⚠️ REGRA DUPLICADA, DE PROPÓSITO E COM CUSTO: a mesma decisão vive em
    // lib/participants/registrar.ts (núcleo do cadastro por link de stand).
    // MUDOU AQUI, MUDA LÁ — e vice-versa. Não foram unificadas porque este fluxo
    // aceita cadastro SEM stand e valida limite por contagem, enquanto o núcleo
    // exige stand e faz reserva atômica de vaga; unificar mexeria no caminho de
    // escrita que o evento inteiro usa. É o padrão handleUpdate/handleDelete de
    // participants/[id].ts, que divergiu por um ano — está anotado nos DOIS
    // arquivos justamente para não repetir por omissão.
    //
    // A diferença em relação ao núcleo: aqui NÃO há revivência. Este endpoint
    // tem 1 participante sem stand no banco inteiro e nenhum no Expofest, então
    // ele recusa com uma mensagem que diz o que fazer, em vez de ganhar um
    // caminho de escrita novo que ninguém exercita.
    const existingUser = await prisma.participant.findFirst({
      where: {
        cpf: cleanCPF,
        eventId: event.id,
        status: 'active',
        isDeleted: false
      }
    })

    if (existingUser) {
      console.log('❌ CPF already exists in this event')
      return res.status(409).json({
        ...respostaCpfDuplicado(identidade.documentType)
      })
    }

    // Linha REMOVIDA do mesmo CPF: o índice UNIQUE (eventId, cpf) recusaria o
    // INSERT logo abaixo com um P2002 cru. Recusa aqui, com texto que orienta.
    const removidoAntes = await prisma.participant.findFirst({
      where: { cpf: cleanCPF, eventId: event.id },
      select: { id: true }
    })
    if (removidoAntes) {
      return res.status(409).json({
        error: 'Previous registration found',
        codigo: identidade.documentType ? 'documentoRemovido' : 'cpfRemovido',
        message:
          `Este ${identidade.documentType ? 'documento' : 'CPF'} teve um cadastro que foi removido neste evento. Use o link de ` +
          'cadastro do seu stand para se inscrever novamente, ou procure a organização.'
      })
    }

    // Validate stand limits if standCode is provided
    let standId: string | null = null
    if (finalStandCode) {
      console.log('🔍 Checking stand limits for:', finalStandCode)

      const stand = await prisma.stand.findFirst({
        where: {
          code: finalStandCode,
          eventId: event.id // Also filter by event for multi-tenant support
        },
        include: {
          _count: {
            // Ocupação considera apenas credenciados ativos (ADENDO seção 2)
            select: {
              participants: { where: { status: 'active', isDeleted: false } }
            }
          }
        }
      })

      if (!stand) {
        // Check if this field requires limits (has hasLimits enabled)
        if (fieldWithLimits) {
          console.log('❌ Stand not found but field requires limits')
          return res.status(400).json({
            error: 'Configuration error',
            codigo: 'standNaoConfigurado',
            message: 'Stand não configurado. Entre em contato com o administrador.'
          })
        }

        console.log('⚠️ Stand not found, proceeding without stand association')
        standId = null
      } else {

      if (!stand.isActive) {
        console.log('❌ Stand is inactive')
        return res.status(400).json({
          error: 'Stand inactive',
          codigo: 'standInativo',
          message: 'Este stand está inativo'
        })
      }

      const currentCount = stand._count.participants
      console.log(`📊 Stand usage: ${currentCount}/${stand.maxRegistrations}`)

      if (currentCount >= stand.maxRegistrations) {
        console.log('❌ Stand limit reached')
        return res.status(400).json({
          error: 'Stand limit reached',
          codigo: 'limiteDoStand',
          message: `O limite de credenciais para este stand foi excedido. Entre em contato com o responsável.`,
          standName: stand.name,
          currentCount: currentCount,
          maxRegistrations: stand.maxRegistrations
        })
      }

        standId = stand.id
        console.log('✅ Stand validation passed')
      }
    }

    // Process face image and Azure data
    let encryptedFaceData = null
    let faceImageUrl = null
    let faceVersion: string | null = null // F5: hash do conteúdo da face
    // Medição REAL de face vinda do detector (MediaPipe) no momento da captura.
    // Substitui o captureQuality fictício: null se o cliente não mediu (legado).
    const faceInterocularPx =
      faceData && typeof faceData.faceInterocularPx === 'number'
        ? faceData.faceInterocularPx
        : null

    // Criptografa a imagem facial (AES-256-GCM) — nunca armazenar plaintext
    if (faceImage) {
      const faceDataUrl = faceImage.includes(',')
        ? faceImage
        : `data:image/jpeg;base64,${faceImage}`
      // BARREIRA DE TAMANHO — ver lib/face/size-limit. Segunda camada: o
      // cliente recomprime em degraus, mas o servidor não pode confiar nisso.
      const tamanho = checkFaceSize(faceDataUrl)
      if (!tamanho.ok) {
        return res.status(413).json({
          error: 'Face image too large',
          codigo: 'fotoGrandeDemais',
          message: FACE_TOO_LARGE_MESSAGE,
          bytes: tamanho.bytes,
          limit: tamanho.limite
        })
      }
      encryptedFaceData = encryptString(faceDataUrl)
      faceVersion = faceVersionOf(faceDataUrl)
      faceImageUrl = null // imagem só é servida decriptada via /api/participant-image (autenticado)
    }

    // "Pedir documento no cadastro": desligada descarta, ligada cobra o
    // obrigatório. Não definida devolve o customData como veio.
    const opcaoDocumento = event.eventConfigs?.requestDocuments
    const docs = opcaoDocumento == null ? null : await configuracaoDeDocumentos(prisma, event.id)
    const comDocumentos = aplicarOpcaoDocumento(opcaoDocumento, customData, docs?.campos ?? [], docs?.documentos ?? [])
    if (!comDocumentos.ok) {
      return res.status(400).json({
        error: 'Document required', codigo: comDocumentos.codigo, parametros: { label: comDocumentos.label }, message: comDocumentos.message
      })
    }

    // Separate documents from other custom data
    const { documents, ...otherCustomData } = comDocumentos.customData

    // [assim-mesmo] Captura sem validação (câmera do sistema com MediaPipe morto):
    // faceInterocularPx null + faceData.faceDetected === false → marca p/ conferência
    // (distingue de legado, que é null SEM esta chave). Ver painel/export "Sem validação".
    if (faceData && faceData.faceDetected === false) {
      otherCustomData.__faceUnvalidated = true
    }

    // LGPD: retenção de dados biométricos — expurgo 90 dias após o fim do evento
    const retentionDays = parseInt(process.env.DATA_RETENTION_DAYS || '90', 10)
    const retentionDate = new Date(event.endDate)
    retentionDate.setDate(retentionDate.getDate() + retentionDays)

    // Termo versionado: server-authoritative. Se o evento ativou uma versão,
    // exige eco da mesma versão (corrida → 409) e carimba versão + snapshot.
    // Evento sem versão ativa → stamp vazio (mantém o fluxo antigo idêntico).
    let consentStamp
    try {
      consentStamp = resolveConsentStamp(event, consentTermVersion, { retentionDays })
    } catch (e) {
      if (e instanceof ConsentVersionMismatch) {
        return res.status(409).json({
          error: 'Consent term updated',
          codigo: 'termoAtualizado',
          message: 'O termo de consentimento foi atualizado. Recarregue a página para ler e aceitar a nova versão.',
          currentVersion: e.expected
        })
      }
      throw e
    }

    // Create participant
    const participant = await prisma.participant.create({
      data: {
        name: name.trim(),
        cpf: cleanCPF,
        email: email || null,
        documentType: identidade.documentType, // null = CPF
        documentCountry: identidade.documentCountry,
        phone: telefone.telefone, // BR: só dígitos, sem +55; estrangeiro: "+595..."
        eventId: event.id, // Use eventId from found event
        eventCode: event.code, // Keep eventCode for backward compatibility
        standId: standId, // Associate with stand if provided
        faceImageUrl: faceImageUrl, // Store complete face image
        faceData: encryptedFaceData,
        faceInterocularPx: faceInterocularPx,
        ...faceMetricsForPrisma(faceData),
        faceVersion: faceVersion,
        consentAccepted: consent,
        consentIp: req.headers['x-forwarded-for'] as string || req.socket.remoteAddress || 'unknown',
        consentDate: new Date(),
        consentText: consentStamp.consentText, // snapshot do termo aceito (null = fluxo antigo)
        consentTermVersion: consentStamp.consentTermVersion, // versão aceita (null = fluxo antigo)
        retentionDate,
        deviceInfo: req.headers['user-agent'] || 'unknown',
        documents: encryptDocuments(documents || {}), // cifrado em repouso (AES-256-GCM)
        customData: otherCustomData || {} // Store other custom fields
      }
    })

    console.log('✅ Participant created successfully:', participant.id)

    // Evento SEM-APROVAÇÃO: o participante já fica elegível no registro → atribui
    // identidade e enfileira o fan-out aqui (em eventos com aprovação, isso
    // acontece no approve-participant). Idempotente e não-fatal.
    if (event.requiresApprovalForAccess === false) {
      try {
        await onBecameEligible(event.id, participant.id)
      } catch (syncErr) {
        console.error('fan-out do sync falhou no registro sem-aprovação:', syncErr)
      }
    }

    return res.status(201).json({
      success: true,
      registrationId: participant.id,
      message: 'Cadastro realizado com sucesso',
      participant: {
        id: participant.id,
        name: participant.name,
        eventCode: participant.eventCode,
        registeredAt: participant.createdAt
      }
    })

  } catch (error: any) {
    console.error('💥 Registration error:', error)
    console.error('Error details:', {
      name: error.name,
      message: error.message,
      code: error.code,
      meta: error.meta
    })
    
    // Handle Prisma errors
    if (error.code === 'P2002') {
      return res.status(409).json({
        ...respostaCpfDuplicado(req.body?.documentType)
      })
    }
    
    if (error.code === 'P2025') {
      return res.status(400).json({
        error: 'Record not found',
        codigo: 'registroNaoEncontrado',
        message: 'Registro não encontrado'
      })
    }
    
    if (error.code?.startsWith('P')) {
      // Other Prisma errors
      return res.status(400).json({
        error: 'Database error',
        codigo: 'erroAoSalvar',
        message: 'Erro ao salvar dados. Verifique as informações e tente novamente.',
        details: error.message
      })
    }

    return res.status(500).json({
      error: 'Internal server error',
      codigo: 'erroInterno',
      message: 'Erro interno do servidor. Tente novamente.',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
}

// Configure body parser to accept larger payloads
// Increased to 10MB to handle high-res images from mobile cameras
export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
}