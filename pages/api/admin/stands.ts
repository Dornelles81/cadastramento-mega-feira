import { NextApiRequest, NextApiResponse } from 'next';
import { invalidateStandCache } from '../../../lib/cache';
import { prisma } from '../../../lib/prisma'
import { withApiAuth, ADMIN_ROLES } from '../../../lib/api-auth'
import { occupiedSlotsRelationWhere } from '../../../lib/stand-access/occupancy'

// API para gerenciamento de Stands (CRUD)
async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  try {
    switch (req.method) {
      case 'GET':
        await handleGet(req, res);
        break;

      case 'POST':
        await handlePost(req, res);
        break;

      case 'PUT':
        await handlePut(req, res);
        break;

      case 'DELETE':
        await handleDelete(req, res);
        break;

      default:
        res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error: any) {
    console.error('Stand API Error:', error);
    res.status(500).json({
      error: 'Internal server error',
      codigo: 'erroInterno',
      details: error.message
    });
  } finally {
  }
}

// GET - Listar stands ou buscar por ID
async function handleGet(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const { id, code, eventCode, active } = req.query;

  // Buscar stand específico por ID
  if (id) {
    const stand = await prisma.stand.findUnique({
      where: { id: id as string },
      include: {
        participants: {
          select: {
            id: true,
            name: true,
            cpf: true,
            email: true,
            createdAt: true,
            approvalStatus: true
          }
        },
        _count: {
          select: { participants: true }
        }
      }
    });

    if (!stand) {
      res.status(404).json({ error: 'Stand not found', codigo: 'standNaoEncontrado' });
      return;
    }

    res.status(200).json(stand);
    return;
  }

  // Buscar stand por código
  if (code) {
    const stand = await prisma.stand.findFirst({
      where: { code: code as string },
      include: {
        _count: {
          select: { participants: true }
        }
      }
    });

    if (!stand) {
      res.status(404).json({ error: 'Stand not found', codigo: 'standNaoEncontrado' });
      return;
    }

    res.status(200).json(stand);
    return;
  }

  // Listar todos os stands com filtros opcionais
  const where: any = {
    // Excluir stands auto-criados por campos personalizados
    // Usar OR para incluir stands com description null (NOT LIKE exclui NULL no PostgreSQL)
    OR: [
      { description: null },
      { NOT: { description: { contains: 'Auto-criado pelo campo:' } } }
    ]
  };

  if (eventCode) {
    where.eventCode = eventCode;
  }

  if (active !== undefined) {
    where.isActive = active === 'true';
  }

  const stands = await prisma.stand.findMany({
    where,
    include: {
      _count: {
        // Ocupação canônica (Fase 7): ativos + slots travados até a virada
        select: {
          participants: { where: occupiedSlotsRelationWhere() }
        }
      },
      accessTokens: {
        where: { revokedAt: null },
        select: { scope: true, createdAt: true, expiresAt: true, lastUsedAt: true },
        orderBy: { createdAt: 'desc' }
      }
    },
    orderBy: [
      { isActive: 'desc' },
      { name: 'asc' }
    ]
  });

  // Calcular estatísticas
  const now = new Date();
  const stats = stands.map(({ accessTokens, ...stand }) => {
    // Tokens ativos e não expirados (já ordenados createdAt desc → o 1º de
    // cada scope é o mais recente). Fatia 4: flags por scope.
    const live = accessTokens.filter((t) => !t.expiresAt || t.expiresAt >= now);
    const reg = live.find((t) => t.scope === 'register');
    const man = live.find((t) => t.scope === 'manage');
    return {
      ...stand,
      currentCount: stand._count.participants,
      availableSlots: stand.maxRegistrations - stand._count.participants,
      usagePercentage: (stand._count.participants / stand.maxRegistrations) * 100,
      isFull: stand._count.participants >= stand.maxRegistrations,
      // Flags por scope (Fatia 4)
      hasRegisterLink: !!reg,
      hasManageLink: !!man,
      registerGeneratedAt: reg?.createdAt ?? null,
      registerLastUsedAt: reg?.lastUsedAt ?? null,
      manageGeneratedAt: man?.createdAt ?? null,
      manageLastUsedAt: man?.lastUsedAt ?? null,
      // Bridge p/ a UI atual (remover na Fatia 6, quando a UI usar os flags por scope)
      hasActiveLink: !!reg || !!man,
      linkGeneratedAt: (man ?? reg)?.createdAt ?? null,
      linkLastUsedAt: (man ?? reg)?.lastUsedAt ?? null
    };
  });

  res.status(200).json({
    stands: stats,
    total: stands.length,
    active: stands.filter(s => s.isActive).length,
    full: stats.filter(s => s.isFull).length,
    withoutRegistrations: stats.filter(s => s.currentCount === 0).length
  });
}

// POST - Criar novo stand
async function handlePost(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const {
    name,
    code,
    description,
    maxRegistrations = 3,
    eventCode,
    responsibleName,
    responsibleEmail,
    responsiblePhone,
    location,
    notes
  } = req.body;

  // Validação
  if (!name || !code) {
    res.status(400).json({ error: 'Name and code are required', codigo: 'nomeECodigo' });
    return;
  }

  if (maxRegistrations < 1) {
    res.status(400).json({ error: 'Max registrations must be at least 1', codigo: 'limiteMinimo' });
    return;
  }

  // Verificar se o código já existe
  const existingStand = await prisma.stand.findFirst({
    where: { code }
  });

  if (existingStand) {
    res.status(409).json({ error: 'Stand code already exists', codigo: 'codigoJaExiste' });
    return;
  }

  // Criar stand
  const stand = await prisma.stand.create({
    data: {
      name,
      code: code.toUpperCase(),
      description,
      maxRegistrations,
      eventCode,
      responsibleName,
      responsibleEmail,
      responsiblePhone,
      location,
      notes: notes || null
    }
  });

  // Invalidar cache de stands
  invalidateStandCache();

  res.status(201).json({
    success: true,
    stand
  });
}

// PUT - Atualizar stand
async function handlePut(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const { id } = req.query;

  if (!id) {
    res.status(400).json({ error: 'Stand ID is required', codigo: 'dadosIncompletos' });
    return;
  }

  const {
    name,
    description,
    maxRegistrations,
    eventCode,
    responsibleName,
    responsibleEmail,
    responsiblePhone,
    location,
    notes,
    isActive
  } = req.body;

  // Verificar se stand existe
  const existingStand = await prisma.stand.findUnique({
    where: { id: id as string },
    include: {
      _count: {
        select: {
          participants: { where: occupiedSlotsRelationWhere() }
        }
      }
    }
  });

  if (!existingStand) {
    res.status(404).json({ error: 'Stand not found', codigo: 'standNaoEncontrado' });
    return;
  }

  // Se tentar reduzir maxRegistrations abaixo do número atual de participantes
  if (maxRegistrations !== undefined && maxRegistrations < existingStand._count.participants) {
    res.status(400).json({
      error: 'Cannot reduce max registrations below current participant count',
      codigo: 'limiteAbaixoDosCadastrados',
      parametros: { atual: String(existingStand._count.participants) },
      currentCount: existingStand._count.participants,
      requestedMax: maxRegistrations
    });
    return;
  }

  // Atualizar stand
  const updateData: any = {};

  if (name !== undefined) updateData.name = name;
  if (description !== undefined) updateData.description = description;
  if (maxRegistrations !== undefined) updateData.maxRegistrations = maxRegistrations;
  if (eventCode !== undefined) updateData.eventCode = eventCode;
  if (responsibleName !== undefined) updateData.responsibleName = responsibleName;
  if (responsibleEmail !== undefined) updateData.responsibleEmail = responsibleEmail;
  if (responsiblePhone !== undefined) updateData.responsiblePhone = responsiblePhone;
  if (location !== undefined) updateData.location = location;
  if (notes !== undefined) updateData.notes = notes;
  if (isActive !== undefined) updateData.isActive = isActive;

  const stand = await prisma.stand.update({
    where: { id: id as string },
    data: updateData,
    include: {
      _count: {
        select: { participants: true }
      }
    }
  });

  // Invalidar cache de stands
  invalidateStandCache(id as string);

  res.status(200).json({
    success: true,
    stand
  });
}

// DELETE - Deletar stand
async function handleDelete(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const { id } = req.query;

  if (!id) {
    res.status(400).json({ error: 'Stand ID is required', codigo: 'dadosIncompletos' });
    return;
  }

  // Verificar se stand existe
  const existingStand = await prisma.stand.findUnique({
    where: { id: id as string }
  });

  if (!existingStand) {
    res.status(404).json({ error: 'Stand not found', codigo: 'standNaoEncontrado' });
    return;
  }

  // Trava: só participantes ATIVOS bloqueiam ("gente dentro"). Os 'removed' já
  // saíram (biometria limpa) e ficam com standId=null (FK SetNull) ao deletar.
  const activeCount = await prisma.participant.count({
    where: { standId: id as string, status: 'active', isDeleted: false }
  });

  if (activeCount > 0) {
    res.status(400).json({
      error: 'Cannot delete stand with registered participants',
      codigo: 'standComParticipantes',
      message: 'Não é possível excluir um stand que ainda tem participantes cadastrados. Exclua os participantes pela lista (no botão Editar do stand) e tente novamente.',
      participantCount: activeCount
    });
    return;
  }

  // Deletar stand
  await prisma.stand.delete({
    where: { id: id as string }
  });

  // Invalidar cache de stands
  invalidateStandCache(id as string);

  res.status(200).json({
    success: true,
    message: 'Stand deleted successfully'
  });
}

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '1mb'
    }
  }
};

export default withApiAuth(handler, { roles: ADMIN_ROLES })
