/**
 * Deixa a demo pronta para apresentar. Rodar também DEPOIS de cada apresentação:
 * apaga os cadastros feitos pelos visitantes, com foto e tudo.
 *
 *   DEMO_RESET=sim node scripts/demo.js script scripts/demo/preparar-apresentacao.ts
 *
 * ⚠️ APAGA TODOS os cadastros de TODOS os eventos do banco da demo e recria os
 * exemplos. Por isso exige DEMO_RESET=sim. Eventos, stands, links e contas ficam:
 * o que já foi distribuído (link do stand, senha) continua valendo.
 *
 *   feria-demo        cadastro público pelo celular. SEM stands de verdade: com
 *                     um stand, o sistema desliga o cadastro público do evento.
 *                     Os expositores aparecem como lista no formulário.
 *   feria-demo-stand  os stands, com cupo, responsável e aprovação pelo gestor
 *
 * Tudo é fictício: nomes inventados, cédulas na faixa 90.xxx.xxx (acima das
 * emitidas), e-mails em example.com, sem telefone. O rosto dos exemplos é um
 * DESENHO feito aqui, com a palavra DEMO; não há foto de ninguém.
 */
import './_guarda'
import sharp from 'sharp'
import { prisma } from '../../lib/prisma'
import { encryptString } from '../../lib/crypto'
import { faceVersionOf } from '../../lib/face/version'
import { resolveConsentStamp } from '../../lib/consent'
import { montarIdentidadeEstrangeira } from '../../lib/participants/documento'
import { aplicarAprovacao } from '../../lib/participants/approval'

if (process.env.DEMO_RESET !== 'sim') {
  console.error('ABORTADO: este script APAGA todos os cadastros da demo. Confirme com DEMO_RESET=sim.')
  process.exit(1)
}

const FERIA = 'Feria Agropecuaria Demo 2027'
// Meio-dia UTC: a data sai igual em qualquer fuso da região.
const INICIO = new Date('2027-04-08T12:00:00.000Z')
const FIM = new Date('2027-04-11T23:00:00.000Z')

const STANDS = [
  { codigo: 'A-01', nome: 'Agroganadera Yvoty Pytã', rubro: 'Ganadería y genética', cupo: 8, pabellon: 'Pabellón A', responsable: 'Rosa Giménez' },
  { codigo: 'A-02', nome: 'Semillas Kuarahy Poty', rubro: 'Semillas e insumos', cupo: 6, pabellon: 'Pabellón A', responsable: 'Hugo Benítez' },
  { codigo: 'B-01', nome: 'Maquinarias Tajy Poty', rubro: 'Maquinaria agrícola', cupo: 10, pabellon: 'Predio exterior B', responsable: 'Liz Ayala' },
  { codigo: 'B-02', nome: 'Riego Ysyry Porã', rubro: 'Riego y silos', cupo: 3, pabellon: 'Predio exterior B', responsable: 'Óscar Villalba' },
  { codigo: 'C-01', nome: 'Nutrición Animal Vaka Rory', rubro: 'Nutrición animal', cupo: 5, pabellon: 'Pabellón C', responsable: 'Nilda Cáceres' }
]

const CARGOS = ['Expositor', 'Comercial', 'Técnico', 'Montaje', 'Proveedor', 'Prensa', 'Visitante profesional']

type Situacao = 'approved' | 'pending' | 'rejected'
type Persona = [nombre: string, cargo: string, situacao: Situacao, stand?: string]

const PUBLICO: Persona[] = [
  ['Derlis Ramón Ortega', 'Visitante profesional', 'approved'],
  ['Mirtha Beatriz Franco', 'Comercial', 'approved', 'Semillas Kuarahy Poty'],
  ['Celso Andrés Riquelme', 'Técnico', 'approved', 'Maquinarias Tajy Poty'],
  ['Gladys Noemí Aquino', 'Prensa', 'approved'],
  ['Fabián Enrique Duarte', 'Proveedor', 'approved', 'Riego Ysyry Porã'],
  ['Lourdes Marlene Vera', 'Visitante profesional', 'pending'],
  ['Arnaldo José Cabañas', 'Expositor', 'pending', 'Agroganadera Yvoty Pytã'],
  ['Sonia Raquel Mereles', 'Montaje', 'pending', 'Nutrición Animal Vaka Rory'],
  ['Wilfrido Daniel Ocampos', 'Técnico', 'pending', 'Agroganadera Yvoty Pytã'],
  ['Patricia Elena Insfrán', 'Visitante profesional', 'rejected']
]

const EQUIPOS: Persona[] = [
  ['Rosa Elizabeth Giménez', 'Expositor', 'approved', 'A-01'],
  ['Marcos Antonio Galeano', 'Técnico', 'approved', 'A-01'],
  ['Yenny Carolina Paredes', 'Comercial', 'pending', 'A-01'],
  ['Ever Sebastián Ledesma', 'Montaje', 'pending', 'A-01'],
  ['Hugo Daniel Benítez', 'Expositor', 'approved', 'A-02'],
  ['Zunilda Isabel Colmán', 'Comercial', 'pending', 'A-02'],
  ['Liz Mariana Ayala', 'Expositor', 'approved', 'B-01'],
  ['Rubén Darío Escurra', 'Técnico', 'approved', 'B-01'],
  ['Nelson Iván Torales', 'Montaje', 'approved', 'B-01'],
  ['Óscar Luis Villalba', 'Expositor', 'approved', 'B-02'],
  ['Teresa Analía Godoy', 'Comercial', 'approved', 'B-02'],
  ['Pedro Gabriel Samudio', 'Técnico', 'pending', 'B-02']
]

const EVENTOS = [
  {
    slug: 'feria-demo', name: FERIA,
    description: 'Inscripción de visitantes, prensa y personal de la feria',
    welcome: 'Bienvenido a la inscripción de la feria. Le llevará menos de dos minutos.',
    success:
      'La organización revisará sus datos y su foto.\n\n' +
      'El día de la feria no necesita credencial impresa: ingrese por los molinetes con reconocimiento facial.',
    standApproval: false
  },
  {
    slug: 'feria-demo-stand', name: `${FERIA} – Expositores`,
    description: 'Inscripción de los equipos de los stands',
    welcome: 'Bienvenido a la inscripción de expositores.',
    success: 'El responsable de su stand revisará sus datos y su foto.',
    standApproval: true
  }
]

/** Retrato DESENHADO: rosto, cabelo e camisa em formas simples. */
async function retrato(i: number): Promise<string> {
  const pele = ['#f1c9a5', '#d9a47a', '#b97f56', '#e6b48d'][i % 4]
  const cabelo = ['#2b211c', '#5a3a22', '#1d1d24', '#8a8078', '#6b4423'][i % 5]
  const roupa = ['#2f6f8f', '#7a9e4b', '#b5533c', '#4b4e8c', '#c08a2d', '#3c7d6a'][i % 6]
  const fundo = ['#e4eef2', '#eef2e1', '#f4e9e1'][i % 3]
  const longo = i % 2 === 1 ? `<path d="M128 250 Q120 60 240 70 Q360 60 352 250 L360 430 L120 430 Z" fill="${cabelo}"/>` : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640" viewBox="0 0 480 640">
    <rect width="480" height="640" fill="${fundo}"/>${longo}
    <path d="M50 640 Q60 470 240 465 Q420 470 430 640 Z" fill="${roupa}"/>
    <rect x="200" y="390" width="80" height="100" rx="34" fill="${pele}"/>
    <ellipse cx="240" cy="275" rx="105" ry="138" fill="${pele}"/>
    <path d="M134 255 Q130 110 240 112 Q350 110 346 255 Q325 175 240 178 Q155 175 134 255 Z" fill="${cabelo}"/>
    <circle cx="200" cy="280" r="10" fill="#26211f"/><circle cx="280" cy="280" r="10" fill="#26211f"/>
    <path d="M180 254 Q200 243 219 254 M261 254 Q280 243 300 254" stroke="${cabelo}" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M240 290 L232 322 L246 322" stroke="#00000055" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M203 353 Q240 380 277 353" stroke="#8c3b34" stroke-width="7" fill="none" stroke-linecap="round"/>
    <text x="240" y="610" text-anchor="middle" font-family="Arial" font-size="34" font-weight="700" fill="#ffffffcc">DEMO</text>
  </svg>`
  const jpg = await sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toBuffer()
  return `data:image/jpeg;base64,${jpg.toString('base64')}`
}

async function limpar() {
  const n = await prisma.participant.deleteMany({}) // aprovações, sync e tokens de edição vão junto (cascade)
  // O registro de auditoria guarda o nome de quem se cadastrou: sai junto.
  await prisma.auditLog.deleteMany({
    where: { OR: [{ entityType: 'participant' }, { targetParticipantId: { not: null } }] }
  })
  console.log(`ok  ${n.count} cadastro(s) apagado(s) em todos os eventos da demo`)
}

async function campos(eventId: string, comExpositor: boolean) {
  const lista = [
    { fieldName: '_system_email', label: 'Correo electrónico', type: 'email', required: false, order: 0 },
    { fieldName: '_system_phone', label: 'Teléfono', type: 'tel', required: true, order: 0 },
    { fieldName: 'cargo', label: 'Función en la feria', type: 'select', required: true, order: 1, options: CARGOS },
    // `estande` é a chave que o painel mostra na coluna Stand.
    ...(comExpositor
      ? [{ fieldName: 'estande', label: 'Empresa o expositor (si corresponde)', type: 'select', required: false, order: 2, options: STANDS.map((s) => s.nome) }]
      : []),
    // enableOCR é o que faz a IMAGEM ser gravada; sem ele só vai o nome do arquivo.
    {
      fieldName: 'documento_de_identidad', label: 'Foto del documento de identidad (opcional)', type: 'file', required: false, order: 3,
      placeholder: 'Cédula de identidad o pasaporte', options: ['jpg', 'jpeg', 'png', 'pdf'], validation: { enableOCR: true, maxSize: 5 }
    }
  ]
  await prisma.customField.deleteMany({ where: { eventId, fieldName: { notIn: lista.map((c) => c.fieldName) } } })
  for (const c of lista) {
    await prisma.customField.upsert({
      where: { fieldName_eventId: { fieldName: c.fieldName, eventId } },
      update: { ...c, active: true }, create: { ...c, eventId, active: true }
    })
  }
}

async function main() {
  await limpar()

  for (const [e, def] of EVENTOS.entries()) {
    const dados = {
      name: def.name, description: def.description, status: 'active', isActive: true, isPublic: true,
      startDate: INICIO, endDate: FIM, timezone: 'America/Asuncion', maxCapacity: 2000,
      venueName: 'Predio Ferial Demo', venueAddress: null,
      ...(def.slug === 'feria-demo'
        ? { venueCity: 'Encarnación', venueState: 'Itapúa' }
        : { venueCity: 'Asunción', venueState: 'Asunción' }),
      organizerName: 'Organización de la feria (demo)'
    }
    // Nome, logo e cor são ajustados na própria demo, conforme o cliente da vez:
    // evento que já existe os conserva (logo e cor nem entram aqui).
    const { name: _nome, ...semNome } = dados
    const ev = await prisma.event.upsert({
      where: { slug: def.slug }, update: semNome,
      create: { ...dados, slug: def.slug, code: def.slug.toUpperCase() }
    })
    const config = {
      requireConsent: true, requireFace: true, autoApprove: false, consentTermVersion: '1.0-es',
      allowForeignDocument: true, defaultCountry: 'PY', standApprovalEnabled: def.standApproval,
      welcomeMessage: def.welcome, successMessage: def.success, standSuccessMessage: null
    }
    await prisma.eventConfig.upsert({ where: { eventId: ev.id }, update: config, create: { ...config, eventId: ev.id } })
    const comStands = def.slug === 'feria-demo-stand'
    await campos(ev.id, !comStands)

    const idDoStand = new Map<string, string>()
    if (comStands) {
      // O stand de teste vira o A-01, para o link já distribuído continuar valendo.
      await prisma.stand.updateMany({ where: { eventId: ev.id, code: 'DEMO-01' }, data: { code: 'A-01' } })
      for (const s of STANDS) {
        const d = {
          name: s.nome, description: s.rubro, maxRegistrations: s.cupo, location: s.pabellon, isActive: true,
          responsibleName: s.responsable, responsibleEmail: `stand.${s.codigo.toLowerCase()}@example.com`,
          eventCode: ev.code, substitutionsUsed: 0
        }
        const atual = await prisma.stand.findFirst({ where: { eventId: ev.id, code: s.codigo } })
        const st = atual
          ? await prisma.stand.update({ where: { id: atual.id }, data: d })
          : await prisma.stand.create({ data: { ...d, eventId: ev.id, code: s.codigo } })
        idDoStand.set(s.codigo, st.id)
      }
    }

    const carimbo = resolveConsentStamp({ ...ev, eventConfigs: config } as any, '1.0-es')
    const retencao = new Date(FIM.getTime() + 90 * 86400000)
    const pessoas = comStands ? EQUIPOS : PUBLICO
    for (const [i, [nome, cargo, situacao, stand]] of pessoas.entries()) {
      const foto = await retrato(i + e * 3)
      const criado = new Date(Date.now() - (pessoas.length - i) * 5.3 * 3600000)
      const numero = String(90100000 + e * 1000 + (i + 1) * 17)
      const p = await prisma.participant.create({
        data: {
          eventId: ev.id, eventCode: ev.code, standId: comStands ? idDoStand.get(stand!) : null, name: nome,
          cpf: montarIdentidadeEstrangeira({ tipo: 'CI', pais: 'PY', numero }), documentType: 'CI', documentCountry: 'PY',
          email: `persona${e + 1}${String(i + 1).padStart(2, '0')}@example.com`,
          faceData: encryptString(foto), faceVersion: faceVersionOf(foto),
          faceInterocularPx: 120, // desenho: valor de exemplo, para não pedir recaptura
          consentAccepted: true, consentDate: criado, ...carimbo, retentionDate: retencao, createdAt: criado,
          customData: { cargo, ...(!comStands && stand ? { estande: stand } : {}) }
        }
      })
      if (situacao !== 'pending') {
        const r = await aplicarAprovacao({
          participantId: p.id, acao: situacao === 'approved' ? 'approve' : 'reject',
          motivo: situacao === 'rejected' ? 'La foto no permite identificar a la persona' : null,
          ator: { tipo: 'admin', email: 'organizacion@example.com' }
        })
        if (!r?.ok) throw new Error(`aprovação de exemplo falhou: ${nome}`)
      }
    }
    for (const id of idDoStand.values()) {
      await prisma.stand.update({ where: { id }, data: { currentCount: await prisma.participant.count({ where: { standId: id } }) } })
    }
    console.log(`ok  ${def.slug}: ${pessoas.length} exemplos${comStands ? `, ${STANDS.length} stands` : ''}`)
  }
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
