'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import MarcaMegacredenciamento from '../../../../components/MarcaMegacredenciamento'
import SyncResumo from '../../../../components/admin/SyncResumo'
import { textoRemocao } from '../../../../lib/participants/removal-label'
import { riscoDeFace, tituloRiscoDeFace } from '../../../../lib/participants/face-risk'
import AvisoRecapturaButton from '../../../../components/admin/AvisoRecapturaButton'
import { useMiniaturas } from '../../../../components/admin/useMiniaturas'
import { generateCompactQRData } from '../../../../lib/qrcode/generator'
import { EnvelopeIcon } from '@heroicons/react/24/outline'
import { digitosDoTelefone } from '../../../../lib/participants/telefone'
import { exibirTelefone, numeroWhatsAppEstrangeiro } from '../../../../lib/participants/telefone-internacional'

/**
 * ÍCONES DESENHADOS, NÃO EMOJI.
 *
 * As colunas de e-mail e telefone nasceram com ✉️ e 💬 e apareceram como
 * QUADRADO VAZIO na máquina de quem usa a tela: emoji depende de a fonte do
 * sistema ter aquele caractere, e num painel administrativo não dá para
 * apostar nisso. SVG inline renderiza em qualquer lugar, não muda de desenho
 * entre sistemas e herda a cor do texto por `currentColor`.
 *
 * O envelope vem do Heroicons, que já é dependência do projeto. O do WhatsApp
 * é traçado aqui porque logo de marca não existe no Heroicons — e o pedido era
 * o ícone do WhatsApp, não um balão de fala genérico (que foi exatamente o que
 * 💬 desenhou quando renderizou).
 */
function IconeWhatsApp({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  )
}


interface Participant {
  id: string
  name: string
  cpf: string
  email?: string
  phone?: string
  eventCode: string
  createdAt: string
  consentAccepted: boolean
  faceInterocularPx?: number | null
  faceStatus?: 'unmeasured' | 'no_face' | 'too_small' | 'valid'
  /** Tem foto de verdade (faceData/faceImageUrl). NÃO usar faceVersion para isto. */
  temFoto?: boolean
  /** Estado nos terminais, só das linhas em push. */
  sync?: { total: number; sincronizadas: number; desatualizadas: number; falhas: number; pendentes: number }
  hasValidFace: boolean
  faceUnvalidated?: boolean // [assim-mesmo] capturado sem validação (detector morto)
  faceImageUrl?: string
  faceImage?: string
  customData?: any
  documents?: any
  approvalStatus?: string
  approvedAt?: string
  approvedBy?: string
  rejectionReason?: string
  credentialPrinted?: boolean
  credentialPrintedAt?: string
  /** 'active' | 'removed' — removido = excluído pelo gestor do stand */
  status?: string
  /** Presente só para removidos: quando e por quem (audit log) */
  removal?: { at: string | null; by: string | null } | null
}

const MOCK_PARTICIPANTS: Participant[] = [
  {
    id: '1',
    name: 'João Silva',
    cpf: '123.456.789-00',
    email: 'joao@email.com',
    phone: '(11) 99999-1234',
    event: 'expointer',
    mesa: '01',
    registeredAt: '2025-08-14T10:30:00Z',
    faceImage: {
      data: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAoACgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5/ooooA//2Q==',
      metadata: {
        width: 640,
        height: 480,
        format: 'jpeg',
        quality: 0.9,
        fileSize: 45672,
        capturedAt: '2025-08-14T10:30:00Z'
      }
    }
  },
  {
    id: '2', 
    name: 'Maria Santos',
    cpf: '987.654.321-00',
    phone: '(11) 98888-5678',
    event: 'freio-de-ouro',
    mesa: '15',
    registeredAt: '2025-08-14T11:15:00Z',
    faceImage: {
      data: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAoACgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5/ooooA//2Q==',
      metadata: {
        width: 640,
        height: 480,
        format: 'jpeg',
        quality: 0.85,
        fileSize: 42315,
        capturedAt: '2025-08-14T11:15:00Z'
      }
    }
  },
  {
    id: '3',
    name: 'Carlos Oliveira', 
    cpf: '456.789.123-00',
    email: 'carlos@email.com',
    phone: '(11) 97777-9012',
    event: 'morfologia',
    mesa: '33',
    registeredAt: '2025-08-14T09:45:00Z',
    faceImage: {
      data: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAoACgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5/ooooA//2Q==',
      metadata: {
        width: 640,
        height: 480,
        format: 'jpeg',
        quality: 0.9,
        fileSize: 48923,
        capturedAt: '2025-08-14T09:45:00Z'
      }
    }
  }
]

interface Stand {
  code: string
  name: string
  count: number
}

interface Event {
  id: string
  name: string
  code: string
  slug: string
}

export default function EventAdminPage() {
  const params = useParams()
  const router = useRouter()
  const { data: session, status } = useSession()
  const eventSlug = params?.slug as string

  // Check if user is Super Admin
  const isSuperAdmin = (session?.user as any)?.role === 'SUPER_ADMIN'

  const [event, setEvent] = useState<Event | null>(null)
  const [participants, setParticipants] = useState<Participant[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedStand, setSelectedStand] = useState<string>('all')
  // Toggle "mostrar excluídos pelo gestor" (default off). Sem ele, o filtro
  // esconde a CAUSA de um CPF continuar bloqueado para recadastro.
  const [showRemoved, setShowRemoved] = useState(false)
  const [faceUnvalidatedOnly, setFaceUnvalidatedOnly] = useState(false) // [assim-mesmo] listar só sem-validação
  const [stands, setStands] = useState<Stand[]>([])
  const [darkMode, setDarkMode] = useState(false)
  const [editingParticipant, setEditingParticipant] = useState<Participant | null>(null)
  /**
   * Menu "⋯" da coluna Ações.
   *
   * A posição é FIXA, calculada a partir do botão, e não um dropdown absoluto
   * dentro da célula: a tabela vive num contêiner com `overflow-x-auto`, e todo
   * filho posicionado seria RECORTADO por essa borda — o menu apareceria pela
   * metade, que é a versão nova do problema que este menu veio resolver.
   *
   * Guarda o participante inteiro, e não o id: os itens do menu precisam de
   * `credentialPrinted` para escolher entre "imprimir" e "reimprimir".
   */
  const [menuAcoes, setMenuAcoes] = useState<{ participant: Participant; top: number; right: number } | null>(null)

  const abrirMenuAcoes = (e: React.MouseEvent<HTMLButtonElement>, participant: Participant) => {
    const r = e.currentTarget.getBoundingClientRect()
    const LARGURA = 208 // w-52
    setMenuAcoes({
      participant,
      top: r.bottom + 6,
      // Ancorado à DIREITA do botão, que é a borda por onde a tela acaba.
      // O limite inferior impede que um botão muito à esquerda (tela estreita,
      // zoom alto) jogue o menu para fora do lado oposto.
      right: Math.min(
        Math.max(8, window.innerWidth - r.right),
        Math.max(8, window.innerWidth - LARGURA - 8)
      )
    })
  }

  /**
   * O menu não acompanha a página: se algo rolar ou a tela mudar de tamanho, as
   * coordenadas congeladas viram mentira e ele ficaria pairando longe do botão.
   * Fechar é mais honesto (e mais barato) do que recalcular.
   */
  useEffect(() => {
    if (!menuAcoes) return
    const fechar = () => setMenuAcoes(null)
    const porTecla = (ev: KeyboardEvent) => { if (ev.key === 'Escape') fechar() }
    window.addEventListener('scroll', fechar, true) // captura: a rolagem da tabela conta
    window.addEventListener('resize', fechar)
    window.addEventListener('keydown', porTecla)
    return () => {
      window.removeEventListener('scroll', fechar, true)
      window.removeEventListener('resize', fechar)
      window.removeEventListener('keydown', porTecla)
    }
  }, [menuAcoes])

  /** Item do menu. `py-2.5` não é enfeite: é alvo de toque no celular. */
  const classeItemMenu = (perigo = false) =>
    `w-full text-left px-4 py-2.5 text-sm transition-colors ${
      perigo
        ? 'text-red-600 hover:bg-red-50'
        : darkMode
          ? 'text-gray-200 hover:bg-gray-700'
          : 'text-gray-700 hover:bg-gray-100'
    }`

  const [viewingImage, setViewingImage] = useState<Participant | null>(null)
  const [loading, setLoading] = useState(false)
  // Miniatura (lista) e foto cheia (modais) vêm por caminhos separados — ver
  // loadParticipants. Os dois ficam só na memória da aba.
  const { miniaturas, refMiniatura } = useMiniaturas(eventSlug)
  const [fotosCheias, setFotosCheias] = useState<Record<string, string>>({})
  const [hasAccess, setHasAccess] = useState<boolean | null>(null)
  const [selectedParticipants, setSelectedParticipants] = useState<Set<string>>(new Set())
  const [printingBulk, setPrintingBulk] = useState(false)
  const [printingLabels, setPrintingLabels] = useState(false)
  // Cache do link de edição por participante (ref, não estado: imune ao race
  // dos setEditingParticipant subsequentes dos handlers). DEVE ficar aqui no
  // topo, antes de qualquer early-return — senão o nº de hooks muda entre
  // renders quando o acesso resolve e dá React #310 (regra dos Hooks).
  const editLinkRef = useRef<{ id: string; url: string } | null>(null)

  // Calculate stands and their counts whenever participants change
  useEffect(() => {
    const standCounts: Record<string, { name: string, count: number }> = {}

    participants.forEach(participant => {
      // Stand REAL vem do relacionamento (standName via standId no endpoint).
      // 'Sem stand' só para quem realmente não tem stand vinculado (standName nulo).
      const standName = (participant as any).standName || 'Sem stand'
      if (!standCounts[standName]) {
        standCounts[standName] = {
          name: standName,
          count: 0
        }
      }
      standCounts[standName].count++
    })

    const standsArray: Stand[] = Object.entries(standCounts).map(([code, data]) => ({
      code,
      name: data.name,
      count: data.count
    })).sort((a, b) => {
      // "Sem stand" não é um stand: vai por último, como na tela de credenciais.
      if (a.name === 'Sem stand') return 1
      if (b.name === 'Sem stand') return -1
      return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })
    })

    setStands(standsArray)
  }, [participants])

  // Load dark mode preference
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedDarkMode = localStorage.getItem('adminDarkMode')
      setDarkMode(savedDarkMode === 'true')
    }
  }, [])

  // Save dark mode preference
  const toggleDarkMode = () => {
    const newDarkMode = !darkMode
    setDarkMode(newDarkMode)
    if (typeof window !== 'undefined') {
      localStorage.setItem('adminDarkMode', String(newDarkMode))
    }
  }

  // Authentication check - redirect to login if not authenticated
  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/admin/login')
    }
  }, [status, router])

  // Get event info from session or API
  useEffect(() => {
    if (status === 'authenticated' && session?.user) {
      const user = session.user as any

      // Find event in user's events list
      if (user.events && user.events.length > 0) {
        const userEvent = user.events.find((e: any) => e.slug === eventSlug)
        if (userEvent) {
          setEvent({
            id: userEvent.id,
            name: userEvent.name,
            code: userEvent.code,
            slug: userEvent.slug
          })
        }
      }

      // If Super Admin and no event in list, fetch from API to get correct eventId
      if (user.role === 'SUPER_ADMIN' && !event) {
        const loadEventFromAPI = async () => {
          try {
            const response = await fetch(`/api/admin/eventos/${eventSlug}`)
            if (response.ok) {
              const data = await response.json()
              if (data.event) {
                setEvent({
                  id: data.event.id,
                  name: data.event.name,
                  code: data.event.code,
                  slug: data.event.slug
                })
              }
            }
          } catch (error) {
            console.error('❌ Error loading event from API:', error)
            // Fallback to placeholder if API fails
            setEvent({
              id: '',
              name: eventSlug.replace(/-/g, ' ').toUpperCase(),
              code: '',
              slug: eventSlug
            })
          }
        }
        loadEventFromAPI()
      }
    }
  }, [status, session, eventSlug])

  // Access control - check if user has permission for this event
  useEffect(() => {
    if (status === 'authenticated' && session?.user) {
      const user = session.user as any
      const isSuperAdmin = user.role === 'SUPER_ADMIN'

      console.log('🔐 Access Check:', {
        user: user.email,
        role: user.role,
        isSuperAdmin,
        eventSlug,
        userEvents: user.events
      })

      if (isSuperAdmin) {
        // Super Admin has access to all events
        console.log('✅ Super Admin - Access granted')
        setHasAccess(true)
      } else {
        // Check if Event Admin has access to this specific event
        const userEvents = user.events || []
        const eventAccess = userEvents.find((e: any) => e.slug === eventSlug)
        console.log('🔍 Event Admin check:', { found: !!eventAccess, eventAccess })
        setHasAccess(!!eventAccess)
      }
    } else if (status === 'unauthenticated') {
      console.log('❌ Not authenticated')
      setHasAccess(false)
    }
  }, [status, session, eventSlug])

  // Load participants from database with filters.
  // NÃO recebe termo de busca: a busca é client-side (ver `filteredParticipants`) e o
  // endpoint não filtra por ela. O filtro que existia aqui era redundante com aquele e
  // ainda corrompia o estado — ver o comentário abaixo, onde ele foi removido.
  const loadParticipants = async () => {
    setLoading(true)
    try {
      // Use eventId if available and valid (more reliable), otherwise fall back to eventCode
      const hasValidEventId = event?.id && event.id.length > 0
      const queryParam = hasValidEventId
        ? `eventId=${event.id}`
        : `eventCode=${eventSlug.toUpperCase()}`

      console.log('📥 Loading participants for:', {
        eventSlug,
        eventId: event?.id,
        hasValidEventId,
        queryParam
      })

      // Use admin API with event filter - CRITICAL: Only load this event's participants.
      // O default do endpoint já esconde removidos (status='removed') e purgados
      // LGPD (isDeleted); includeRemoved=1 é o toggle da barra de filtros.
      const response = await fetch(
        `/api/admin/participants-full?${queryParam}${showRemoved ? '&includeRemoved=1' : ''}`
      )
      if (response.ok) {
        const data = await response.json()
        // `participants` guarda a lista COMPLETA do evento, sem recorte de busca.
        // Antes havia aqui um filtro por nome/CPF que era redundante com o de
        // `filteredParticipants` (que já filtra por nome, CPF, e-mail, telefone e stand)
        // e corrompia o estado: depois de uma busca, `participants` passava a conter só
        // os resultados, e o dropdown de stands, as contagens por stand e o "Total de
        // registros" eram calculados sobre esse subconjunto.
        const participants = data.participants || []

        // A lista chega SEM foto nenhuma (só `temFoto`). A miniatura de cada
        // linha é pedida quando ela aparece na tela (useMiniaturas), e a foto
        // cheia quando alguém abre o participante. Antes vinha a foto cheia de
        // todos no JSON — ~180 MB para o Expofest — e ainda havia aqui um laço
        // que pedia /api/participant-image, UMA A UMA e em sequência, para cada
        // pessoa sem foto.
        setParticipants(participants)
      }
    } catch (error) {
      console.error('Failed to load participants:', error)
    } finally {
      setLoading(false)
    }
  }

  // ── Carregamento da lista — UM efeito só ────────────────────────────────
  // Antes eram dois, e ambos dependiam de `event`, o OBJETO: um disparava na hora e o
  // outro 500ms depois, na mesma transição, resultando em duas chamadas por carga. Pior,
  // o efeito que popula `event` (acima) chama setEvent com um literal novo a cada
  // execução e depende de `session`, cuja identidade muda em re-render — cada troca
  // dessas refazia o par inteiro, sem bail-out do React.
  //
  // A dependência agora é `event?.id`, uma STRING: identidade instável de objeto deixa de
  // importar. `temEvento` é separado do id porque o fallback de SUPER_ADMIN (quando a API
  // do evento falha) grava um evento com id vazio, e nesse caso a lista ainda carrega —
  // por eventCode. Gatilhar em `eventId` truthy quebraria esse caminho.
  //
  // `searchTerm` NÃO é gatilho: a busca é client-side (`filteredParticipants`) e o
  // endpoint não a recebe. Mantê-la aqui — como estava — fazia cada tecla digitada
  // rebaixar-se a um novo download da lista inteira, sem alterar em nada o que voltava.
  // `showRemoved` continua, esse sim muda a query (includeRemoved).
  const eventId = event?.id ?? null
  const temEvento = !!event

  useEffect(() => {
    if (!hasAccess || !temEvento) return
    loadParticipants()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAccess, temEvento, eventId, showRemoved])

  // ── Foto cheia: só para quem está ABERTO num modal ─────────────────────
  // Enquanto ela não chega, o modal mostra a miniatura (se já veio) e segue
  // utilizável. Este hook fica aqui em cima, antes de qualquer early-return
  // (regra dos Hooks — ver o comentário do editLinkRef).
  const idAberto = viewingImage?.id ?? editingParticipant?.id ?? null
  const semFotoAberto =
    (viewingImage?.id === idAberto ? viewingImage : editingParticipant)?.temFoto === false
  useEffect(() => {
    if (!idAberto || semFotoAberto || fotosCheias[idAberto]) return
    const ctrl = new AbortController()
    fetch(`/api/participant-image?id=${idAberto}`, { signal: ctrl.signal, cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        // `placeholder` é o SVG de iniciais do endpoint: não é foto, não guarda.
        if (d?.type === 'url' && d.imageUrl) setFotosCheias(prev => ({ ...prev, [idAberto]: d.imageUrl }))
      })
      .catch(() => {})
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idAberto, semFotoAberto])

  // Show loading while checking authentication
  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-4">⏳</div>
          <p className="text-gray-600">Verificando autenticação...</p>
        </div>
      </div>
    )
  }

  // Show access denied if user doesn't have permission
  if (status === 'authenticated' && hasAccess === false) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg shadow-lg p-8 w-full max-w-md text-center">
          <div className="text-6xl mb-4">🚫</div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">
            Acesso Negado
          </h1>
          <p className="text-gray-600 mb-6">
            Você não tem permissão para acessar este evento.
          </p>
          <button
            onClick={() => router.push('/admin/dashboard')}
            className="px-6 py-3 bg-mega-500 text-white rounded-lg font-semibold hover:bg-mega-600 transition-colors"
          >
            Voltar ao Dashboard
          </button>
        </div>
      </div>
    )
  }

  // Show loading while checking access
  if (hasAccess === null) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-4">⏳</div>
          <p className="text-gray-600">Verificando permissões...</p>
        </div>
      </div>
    )
  }

  // Filter participants by search term and selected stand
  const filteredParticipants = participants.filter(participant => {
    // Filter by search term (inclui o nome do stand real)
    const matchesSearch = !searchTerm ||
      participant.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      participant.cpf.includes(searchTerm) ||
      participant.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      participant.phone?.includes(searchTerm) ||
      (participant as any).standName?.toLowerCase().includes(searchTerm.toLowerCase())

    // Filter by selected stand — usa o standName REAL (relação via standId),
    // com o MESMO fallback 'Sem stand' do dropdown p/ o filtro casar.
    const participantStand = (participant as any).standName || 'Sem stand'
    const matchesStand = selectedStand === 'all' || participantStand === selectedStand

    // [assim-mesmo] filtro de conferência: só os capturados sem validação
    const matchesUnvalidated = !faceUnvalidatedOnly || participant.faceUnvalidated === true

    return matchesSearch && matchesStand && matchesUnvalidated
  })

  const formatEventName = (eventCode: string) => {
    switch(eventCode) {
      case 'expointer': return 'Expointer'
      case 'freio-de-ouro': return 'Freio de Ouro'
      case 'morfologia': return 'Morfologia'
      case 'MEGA-FEIRA-2025': return 'Mega Feira 2025'
      default: return eventCode
    }
  }

  // Gera (uma vez por participante) o link de edição self-service tokenizado
  // e o cacheia, evitando gerações múltiplas — cada geração revoga a anterior.
  // Substitui o antigo `/?update=<id>` montado no cliente por uma prova de
  // posse derivada de token validado no servidor.
  const ensureEditLink = async (): Promise<string> => {
    const pid = editingParticipant.id
    if (editLinkRef.current?.id === pid) return editLinkRef.current.url
    const res = await fetch(`/api/admin/participants/${pid}/edit-link`, { method: 'POST' })
    if (!res.ok) {
      alert('Erro ao gerar o link de edição. Tente novamente.')
      throw new Error('edit-link failed')
    }
    const data = await res.json()
    editLinkRef.current = { id: pid, url: data.url }
    return data.url as string
  }

  const handleEdit = (participant: Participant) => {
    console.log('📝 Editing participant - FIELDS:', {
      id: participant.id,
      name: participant.name,
      cpf: participant.cpf,
      email: participant.email,
      phone: participant.phone,
      eventCode: participant.eventCode,
      hasImage: !!participant.faceImageUrl
    })
    // Create explicit copy to avoid reference issues
    const copy: Participant = {
      id: participant.id,
      name: participant.name || '',
      cpf: participant.cpf || '',
      email: participant.email || '',
      phone: participant.phone || '',
      eventCode: participant.eventCode || '',
      createdAt: participant.createdAt,
      consentAccepted: participant.consentAccepted,
      faceInterocularPx: participant.faceInterocularPx,
      faceStatus: participant.faceStatus,
      hasValidFace: participant.hasValidFace,
      faceUnvalidated: participant.faceUnvalidated,
      faceImageUrl: participant.faceImageUrl,
      faceImage: participant.faceImage,
      customData: participant.customData,
      documents: participant.documents,
      approvalStatus: participant.approvalStatus,
      approvedAt: participant.approvedAt,
      approvedBy: participant.approvedBy,
      rejectionReason: participant.rejectionReason
    }
    console.log('📝 Copy created:', copy.name, copy.cpf)
    setEditingParticipant(copy)
  }

  const handleSave = async () => {
    if (editingParticipant) {
      try {
        const response = await fetch(`/api/admin/participants/${editingParticipant.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(editingParticipant)
        })
        
        if (response.ok) {
          // Atualiza a linha na lista com o que o SERVIDOR gravou.
          //
          // Antes isto substituia a linha inteira por `editingParticipant`, a
          // copia local do formulario. Duas consequencias:
          //
          //  1. exibia o que foi ENVIADO, nao o que foi salvo — qualquer
          //     normalizacao, corte ou campo ignorado pelo backend so aparecia
          //     no proximo carregamento;
          //  2. a copia e PARCIAL: `handleEdit` monta ~20 campos e nao inclui
          //     `standName`. E o filtro por stand le exatamente ele
          //     (`standName || 'Sem stand'`), entao editar com um stand
          //     selecionado no dropdown fazia o cadastro SUMIR da tela, intacto
          //     no banco, ate um F5. Aconteceu em 07/09/2026.
          //
          // O PUT agora devolve o participante no mesmo formato da listagem. O
          // spread sobre `p` e cinto e suspensario: se algum dia a resposta vier
          // sem um campo, o valor que ja estava na linha sobrevive em vez de
          // virar undefined. Sem recarregar a lista inteira — sao centenas de
          // registros com imagem embutida.
          const salvo = await response.json().catch(() => null)
          setParticipants(prev =>
            prev.map(p =>
              p.id === editingParticipant.id
                ? (salvo?.participant ? { ...p, ...salvo.participant } : { ...p, ...editingParticipant })
                : p
            )
          )
          setEditingParticipant(null)
          alert('Participante atualizado com sucesso! Log de audição registrado.')
        } else {
          alert('Erro ao atualizar participante')
        }
      } catch (error) {
        console.error('Error saving participant:', error)
        alert('Erro ao salvar alterações')
      }
    }
  }

  const handleApprove = async (participant: Participant) => {
    // ── CONFIRMAÇÃO PARA FOTO NÃO VALIDADA ────────────────────────────────
    // Aprovar dispara o fan-out: a foto vai para TODOS os terminais alocados,
    // e a pessoa passa a ter acesso físico. Para quem caiu no `captureAnyway`
    // isso acontece sem que rosto nenhum tenha sido medido — foi assim que
    // uma foto de parede chegou à fila de aprovação.
    //
    // Atrito PROPORCIONAL, não muro: só o caso sem medição alguma pede
    // confirmação. Bloquear de vez empurraria o operador a aprovar por outro
    // caminho, e aí o sinal se perde. Rosto medido e pequeno recebe aviso
    // visual, não diálogo — seria atrito diário sem ganho.
    if (riscoDeFace(participant) === 'nao-validada') {
      const ok = window.confirm(
        `ATENÇÃO — a foto de ${participant.name} NÃO passou pela validação de rosto.\n\n` +
        'A captura foi feita com o detector fora do ar, então ninguém verificou se há ' +
        'um rosto na imagem, nem se está enquadrado.\n\n' +
        'Ao aprovar, esta foto vai para TODOS os terminais do evento e passa a valer ' +
        'como credencial de acesso.\n\n' +
        'Confira a foto antes de continuar. Deseja aprovar mesmo assim?'
      )
      if (!ok) return
    }

    try {
      const response = await fetch('/api/admin/participant-approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantId: participant.id,
          action: 'approve'
        })
      })
      
      const data = await response.json()
      if (response.ok) {
        setParticipants(prev =>
          prev.map(p => p.id === participant.id
            ? { ...p, approvalStatus: 'approved', approvedAt: new Date().toISOString(), approvedBy: 'admin' }
            : p)
        )
        alert(`✅ ${participant.name} aprovado com sucesso!`)
      } else {
        alert(`Erro ao aprovar participante: ${data.error || data.details || response.status}`)
      }
    } catch (error: any) {
      console.error('Error approving participant:', error)
      alert(`Erro ao aprovar participante: ${error.message}`)
    }
  }

  const handleReject = async (participant: Participant) => {
    const reason = prompt(`Motivo da rejeição de ${participant.name}:`)
    if (!reason) return
    
    try {
      const response = await fetch('/api/admin/participant-approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantId: participant.id,
          action: 'reject',
          reason
        })
      })
      
      if (response.ok) {
        // Update local state
        setParticipants(prev => 
          prev.map(p => p.id === participant.id 
            ? { ...p, approvalStatus: 'rejected', rejectionReason: reason } 
            : p)
        )
        alert(`❌ ${participant.name} rejeitado!`)
      } else {
        alert('Erro ao rejeitar participante')
      }
    } catch (error) {
      console.error('Error rejecting participant:', error)
      alert('Erro ao rejeitar participante')
    }
  }

  /**
   * Escape da organização: devolve à equipe alguém que o gestor removeu.
   * Existe porque durante a feira o responsável do stand estará inacessível em
   * algum momento, e a pessoa não pode ficar presa no balcão.
   *
   * Não burla regra: o mesmo núcleo do painel do gestor decide, então
   * `slotLockedUntil` e lotação continuam valendo. O que muda é só quem aciona.
   */
  const handleReativar = async (participant: Participant) => {
    const ok = window.confirm(
      `Trazer ${participant.name} de volta para a equipe?\n\n` +
      'Isso ocupa uma vaga do stand.\n\n' +
      'A foto foi apagada na exclusão — a pessoa vai precisar tirar uma foto nova ' +
      'antes de conseguir entrar no evento.'
    )
    if (!ok) return
    try {
      const res = await fetch(`/api/admin/participants/${participant.id}/reactivate`, {
        method: 'POST'
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert(data.message || data.error || 'Não foi possível reativar.')
        return
      }
      // O link de edição vem quando falta foto: é o caminho para a pessoa
      // resolver na hora, sem uma segunda ida ao balcão.
      if (data.linkEdicao) {
        try { await navigator.clipboard.writeText(data.linkEdicao) } catch {}
        alert(
          `${data.message}\n\nO link para ela tirar a foto foi copiado:\n${data.linkEdicao}`
        )
      } else {
        alert(data.message ?? 'Reativado.')
      }
      loadParticipants()
    } catch (e: any) {
      alert(`Erro ao reativar: ${e.message}`)
    }
  }

  const handleDelete = async (id: string) => {
    if (confirm('Tem certeza que deseja excluir este registro? Esta ação será registrada nos logs.')) {
      try {
        const response = await fetch(`/api/admin/participants/${id}`, {
          method: 'DELETE'
        })

        if (response.ok) {
          // Update local state
          setParticipants(prev => prev.filter(p => p.id !== id))
          alert('Participante excluído com sucesso! Log de exclusão registrado.')
        } else {
          alert('Erro ao excluir participante')
        }
      } catch (error) {
        console.error('Error deleting participant:', error)
        alert('Erro ao excluir participante')
      }
    }
  }

  // Generate QR Code for participant
  const generateParticipantQRCode = async (participant: Participant): Promise<string> => {
    const standCode = participant.customData?.standCode || participant.customData?.estande || ''
    const standName = (participant as any).standName || standCode

    // QR Code payload with participant data
    const qrPayload = {
      id: participant.id,
      name: participant.name,
      cpf: participant.cpf,
      event: event?.code || participant.eventCode,
      stand: standCode,
      standName: standName,
      ts: new Date().toISOString(),
      v: '1.0'
    }

    // Generate QR Code using the QRCode library via dynamic import
    const QRCode = (await import('qrcode')).default
    return QRCode.toDataURL(JSON.stringify(qrPayload), {
      width: 120,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      }
    })
  }

  // Mark participants as printed in DB and update local state
  //
  // O `res.ok` não é zelo: sem ele, os 500 que o endpoint devolvia (ver a nota
  // de bugs em pages/api/admin/mark-credential-printed.ts) passavam batidos e o
  // estado local marcava "impresso" assim mesmo. O menu virava "Reimprimir" na
  // hora e voltava para "Imprimir etiqueta" no reload seguinte, sem nenhum
  // aviso — a tela mentia sobre o que estava no banco. Quando a marca não
  // grava, o certo é NÃO mexer no estado local e dizer isso a quem imprimiu.
  const markAsPrinted = async (ids: string[]) => {
    try {
      const res = await fetch('/api/admin/mark-credential-printed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantIds: ids })
      })
      if (!res.ok) {
        const detalhe = await res.text().catch(() => '')
        console.error('mark-credential-printed falhou', res.status, detalhe)
        alert(
          `A etiqueta foi gerada, mas o registro de impressão NÃO foi salvo (HTTP ${res.status}).\n\n` +
          'A lista continua mostrando "Imprimir etiqueta" para essas pessoas.'
        )
        return
      }
      const now = new Date().toISOString()
      setParticipants(prev =>
        prev.map(p => ids.includes(p.id) ? { ...p, credentialPrinted: true, credentialPrintedAt: now } : p)
      )
    } catch (e) {
      console.error('Failed to mark credentials as printed', e)
      alert('A etiqueta foi gerada, mas o registro de impressão NÃO foi salvo (falha de rede).')
    }
  }

  // Print credential - 54mm x 25mm with QR Code
  const handlePrintCredential = async (participant: Participant) => {
    const standCode = participant.customData?.standCode || participant.customData?.estande || 'N/A'
    const standName = (participant as any).standName || standCode
    const eventName = event?.name || 'Evento'

    // Generate QR Code
    let qrCodeDataUrl = ''
    try {
      qrCodeDataUrl = await generateParticipantQRCode(participant)
    } catch (error) {
      console.error('Failed to generate QR Code:', error)
    }

    // Create print window with credential
    const printWindow = window.open('', '_blank', 'width=500,height=300')
    if (!printWindow) {
      alert('Por favor, permita popups para imprimir a credencial')
      return
    }

    // 54mm x 25mm to accommodate QR Code
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Credencial - ${participant.name}</title>
        <style>
          @page {
            size: 54mm 25mm;
            margin: 0;
          }
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          body {
            font-family: Arial, sans-serif;
            width: 54mm;
            height: 25mm;
            display: flex;
            justify-content: center;
            align-items: center;
            padding: 0.5mm;
            background: white;
            color: #1a1a1a;
          }
          .credential {
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: row;
            align-items: center;
            border: 1px solid #cccccc;
            border-radius: 2mm;
            padding: 1mm;
            gap: 2mm;
          }
          .qr-section {
            flex-shrink: 0;
            width: 18mm;
            height: 18mm;
            background: white;
            border-radius: 1mm;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 0.5mm;
          }
          .qr-section img {
            width: 100%;
            height: 100%;
            object-fit: contain;
          }
          .info-section {
            flex: 1;
            display: flex;
            flex-direction: column;
            justify-content: center;
            text-align: left;
            overflow: hidden;
            gap: 0.5mm;
          }
          .event-name {
            font-size: 5pt;
            font-weight: bold;
            color: #0d9488;
            text-transform: uppercase;
            letter-spacing: 0.3px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .name {
            font-size: 7pt;
            font-weight: bold;
            color: #1a1a1a;
            line-height: 1.1;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .stand-row {
            display: flex;
            align-items: center;
            gap: 1mm;
          }
          .stand-label {
            font-size: 5pt;
            color: #666666;
            text-transform: uppercase;
          }
          .stand {
            font-size: 7pt;
            font-weight: bold;
            color: #0d9488;
          }
          .id-row {
            font-size: 4pt;
            color: #999999;
            font-family: monospace;
          }
          @media print {
            body {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          }
        </style>
      </head>
      <body>
        <div class="credential">
          <div class="qr-section">
            ${qrCodeDataUrl ? `<img src="${qrCodeDataUrl}" alt="QR Code" />` : '<span style="color:#999;font-size:6pt;">QR</span>'}
          </div>
          <div class="info-section">
            <div class="event-name">${eventName}</div>
            <div class="name">${participant.name}</div>
            <div class="stand-row">
              <span class="stand-label">Stand:</span>
              <span class="stand">${standName}</span>
            </div>
            <div class="id-row">${participant.id.substring(0, 8).toUpperCase()}</div>
          </div>
        </div>
        <script>
          window.onload = function() {
            window.print();
            window.onafterprint = function() {
              window.close();
            };
          };
        </script>
      </body>
      </html>
    `)
    printWindow.document.close()
    markAsPrinted([participant.id])
  }

  // Print multiple credentials in a single print window
  const handlePrintBulkCredentials = async (participantIds: string[]) => {
    const targets = filteredParticipants.filter(p => participantIds.includes(p.id))
    if (targets.length === 0) return

    setPrintingBulk(true)
    try {
      // Generate all QR codes in parallel
      const qrCodes = await Promise.all(
        targets.map(p => generateParticipantQRCode(p).catch(() => ''))
      )

      const eventName = event?.name || 'Evento'

      const credentialBlocks = targets.map((participant, i) => {
        const standCode = participant.customData?.standCode || participant.customData?.estande || 'N/A'
        const standName = (participant as any).standName || standCode
        const qr = qrCodes[i]
        return `
          <div class="credential">
            <div class="qr-section">
              ${qr ? `<img src="${qr}" alt="QR" />` : '<span style="color:#999;font-size:6pt;">QR</span>'}
            </div>
            <div class="info-section">
              <div class="event-name">${eventName}</div>
              <div class="name">${participant.name}</div>
              <div class="stand-row">
                <span class="stand-label">Stand:</span>
                <span class="stand">${standName}</span>
              </div>
              <div class="id-row">${participant.id.substring(0, 8).toUpperCase()}</div>
            </div>
          </div>
        `
      }).join('')

      const printWindow = window.open('', '_blank', 'width=600,height=800')
      if (!printWindow) {
        alert('Por favor, permita popups para imprimir as credenciais')
        return
      }

      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Credenciais - ${eventName}</title>
          <style>
            @page { size: 54mm 25mm; margin: 0; }
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body {
              font-family: Arial, sans-serif;
              background: white;
            }
            .credential {
              width: 54mm;
              height: 25mm;
              display: flex;
              flex-direction: row;
              align-items: center;
              border: 1px solid #cccccc;
              border-radius: 2mm;
              padding: 1mm;
              gap: 2mm;
              page-break-after: always;
              background: white;
              color: #1a1a1a;
            }
            .credential:last-child { page-break-after: avoid; }
            .qr-section {
              flex-shrink: 0;
              width: 18mm;
              height: 18mm;
              background: white;
              border-radius: 1mm;
              display: flex;
              align-items: center;
              justify-content: center;
              padding: 0.5mm;
            }
            .qr-section img { width: 100%; height: 100%; object-fit: contain; }
            .info-section {
              flex: 1;
              display: flex;
              flex-direction: column;
              justify-content: center;
              overflow: hidden;
              gap: 0.5mm;
            }
            .event-name {
              font-size: 5pt;
              font-weight: bold;
              color: #0d9488;
              text-transform: uppercase;
              letter-spacing: 0.3px;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .name {
              font-size: 7pt;
              font-weight: bold;
              color: #1a1a1a;
              line-height: 1.1;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .stand-row { display: flex; align-items: center; gap: 1mm; }
            .stand-label { font-size: 5pt; color: #666666; text-transform: uppercase; }
            .stand { font-size: 7pt; font-weight: bold; color: #0d9488; }
            .id-row { font-size: 4pt; color: #999999; font-family: monospace; }
            @media print {
              body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            }
          </style>
        </head>
        <body>
          ${credentialBlocks}
          <script>
            window.onload = function() {
              window.print();
              window.onafterprint = function() { window.close(); };
            };
          <\/script>
        </body>
        </html>
      `)
      printWindow.document.close()
      markAsPrinted(participantIds)
    } finally {
      setPrintingBulk(false)
    }
  }

  // Impressão de etiquetas 100mm×40mm via jsPDF — igual ao controle de acesso
  const handlePrintLabelsPDF = async (participantIds: string[]) => {
    const targets = filteredParticipants.filter(p => participantIds.includes(p.id))
    if (targets.length === 0) return

    setPrintingLabels(true)
    try {
      const { jsPDF } = await import('jspdf')
      const QRCode = (await import('qrcode')).default

      const evName = event?.name || 'Evento'
      const evCode = event?.code || ''

      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [100, 40] })

      for (let i = 0; i < targets.length; i++) {
        if (i > 0) doc.addPage([100, 40], 'landscape')

        const p = targets[i]
        const standCode = p.customData?.standCode || p.customData?.estande || ''
        const standName = (p as any).standName || standCode

        // QR Code — formato compacto compatível com o scanner de acesso
        const qrPayload = generateCompactQRData({
          id: p.id, name: p.name, cpf: p.cpf,
          eventCode: evCode, standCode
        })
        const qrDataUrl = await QRCode.toDataURL(qrPayload, {
          width: 200, margin: 1, errorCorrectionLevel: 'M',
          color: { dark: '#000000', light: '#ffffff' }
        })

        // ── Faixa preta (6mm × 40mm) ──────────────────────────────────────
        doc.setFillColor(0, 0, 0)
        doc.rect(0, 0, 6, 40, 'F')
        doc.setTextColor(0, 0, 0)

        // ── Linha 1: nome do evento ────────────────────────────────────────
        doc.setFontSize(8)
        doc.setFont('helvetica', 'bold')
        doc.text(doc.splitTextToSize(evName.toUpperCase(), 54)[0], 8, 9)

        // ── Linha 2+3: nome do participante (até 2 linhas, 16pt) ──────────
        doc.setFontSize(16)
        doc.setFont('helvetica', 'bold')
        const nameLines = doc.splitTextToSize(p.name, 54)
        doc.text(nameLines[0], 8, 19)
        const hasLine2 = nameLines.length >= 2
        if (hasLine2) doc.text(nameLines[1], 8, 26)

        // ── Linha 4: stand ────────────────────────────────────────────────
        if (standName) {
          doc.setFontSize(9)
          doc.setFont('helvetica', 'bold')
          doc.text(doc.splitTextToSize(standName, 54)[0], 8, hasLine2 ? 34 : 28)
        }

        // ── QR Code (x=64, y=3, 30×30mm) ─────────────────────────────────
        doc.addImage(qrDataUrl, 'PNG', 64, 3, 30, 30)
      }

      const blob = doc.output('blob')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `credenciais-${Date.now()}.pdf`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
      markAsPrinted(participantIds)
    } catch (err) {
      console.error('Erro ao gerar PDF:', err)
      alert('Erro ao gerar PDF de etiquetas.')
    } finally {
      setPrintingLabels(false)
    }
  }

  return (
    <div className={`min-h-screen p-4 ${darkMode ? 'dark bg-gray-900' : 'bg-gray-50'}`}>
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className={`rounded-lg shadow-sm p-4 md:p-6 mb-6 ${darkMode ? 'bg-gray-800' : 'bg-white'}`}>
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div className="flex items-center space-x-4">
              <MarcaMegacredenciamento className="text-base md:text-lg" darkMode={darkMode} />
              <div>
                <h1 className={`text-xl md:text-2xl font-bold mb-1 ${darkMode ? 'text-white' : 'text-gray-800'}`}>
                  📊 {event ? event.name : 'Painel Administrativo'}
                </h1>
                <p className={`text-sm ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                  Gerenciar participantes do evento
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full lg:w-auto">
              <div className="text-left sm:text-right">
                <div className={`text-sm ${darkMode ? 'text-gray-300' : 'text-gray-500'}`}>Total de registros</div>
                <div className={`text-2xl font-bold ${darkMode ? 'text-green-400' : 'text-mega-600'}`}>{participants.length}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => router.push('/admin/dashboard')}
                  className={`inline-flex items-center px-3 py-2 text-sm rounded-lg border transition-colors shadow-sm ${
                    darkMode
                      ? 'bg-gray-700 text-gray-200 border-gray-600 hover:bg-gray-600'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                  }`}
                  title="Voltar ao Dashboard"
                  aria-label="voltar-dashboard-participantes"
                >
                  ← <span className="hidden sm:inline ml-1">Voltar</span>
                </button>
                <a
                  href={`/api/export/participants?format=excel&eventId=${event?.id || ''}&event=${event?.code || ''}`}
                  className="inline-flex items-center px-3 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors shadow-sm"
                  title="Exportar para Excel"
                >
                  📊 <span className="hidden sm:inline ml-1">Excel</span>
                </a>
                <a
                  href={`/api/export/participants?format=pdf&eventId=${event?.id || ''}&event=${event?.code || ''}`}
                  className="inline-flex items-center px-3 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors shadow-sm"
                  title="Exportar para PDF"
                >
                  📄 <span className="hidden sm:inline ml-1">PDF</span>
                </a>
                <a
                  href={event?.id ? `/api/export/qrcodes?eventId=${event.id}&format=batch-json&includeImage=true` : '#'}
                  className="inline-flex items-center px-3 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors shadow-sm"
                  title="Exportar QR Codes (JSON com imagens base64)"
                >
                  📱 <span className="hidden sm:inline ml-1">QR Codes</span>
                </a>
                <a
                  href={event?.id ? `/api/export/qrcodes?eventId=${event.id}&format=csv` : '#'}
                  className="inline-flex items-center px-3 py-2 text-sm bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition-colors shadow-sm"
                  title="Exportar QR Codes (CSV para integração)"
                >
                  📋 <span className="hidden sm:inline ml-1">QR CSV</span>
                </a>
                <a
                  href="/admin/logs"
                  className="inline-flex items-center px-3 py-2 text-sm bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors shadow-sm"
                  title="Ver logs de auditoria"
                >
                  📋 <span className="hidden sm:inline ml-1">Logs</span>
                </a>
                {/* Pedir foto nova aos responsáveis. A prévia (GET) vem antes do
                    envio (POST), sempre: mandar e-mail em nome da organização para
                    dezenas de responsáveis é ação externa e irreversível. */}
                {eventSlug && <AvisoRecapturaButton slug={eventSlug} />}
                {/* Texto, não ícone: emoji vira quadrado vazio em algumas máquinas
                    (ver o comentário de IconeWhatsApp). A API por trás exige
                    canManageAdmins; o botão aparece para todos e a tela explica. */}
                {eventSlug && (
                  <a
                    href={`/admin/eventos/${eventSlug}/balcao`}
                    className="inline-flex items-center px-3 py-2 text-sm bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors shadow-sm"
                    title="Links do balcão de recoleta facial"
                  >
                    Balcão
                  </a>
                )}
                <button
                  onClick={toggleDarkMode}
                  className={`inline-flex items-center px-3 py-2 text-sm rounded-lg transition-colors shadow-sm ${
                    darkMode
                      ? 'bg-yellow-500 text-gray-900 hover:bg-yellow-400'
                      : 'bg-gray-700 text-white hover:bg-gray-600'
                  }`}
                  title={darkMode ? 'Modo Claro' : 'Modo Escuro'}
                >
                  {darkMode ? '☀️' : '🌙'} <span className="hidden sm:inline ml-1">{darkMode ? 'Claro' : 'Escuro'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Search and Filter */}
        <div className={`rounded-lg shadow-sm p-4 md:p-6 mb-6 ${darkMode ? 'bg-gray-800' : 'bg-white'}`}>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
            <div className="flex-1">
              <label className={`block text-sm font-medium mb-2 ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                🔍 Buscar por nome ou CPF
              </label>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-mega-500 text-sm ${
                  darkMode
                    ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400'
                    : 'bg-white border-gray-300 text-gray-900'
                }`}
                placeholder="Digite o nome ou CPF..."
              />
            </div>
            <div className="flex-1 sm:max-w-xs">
              <label className={`block text-sm font-medium mb-2 ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                🏪 Filtrar por stand
              </label>
              <select
                value={selectedStand}
                onChange={(e) => setSelectedStand(e.target.value)}
                className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-mega-500 text-sm ${
                  darkMode
                    ? 'bg-gray-700 border-gray-600 text-white'
                    : 'bg-white border-gray-300 text-gray-900'
                }`}
              >
                <option value="all">Todos os stands ({participants.length})</option>
                {stands.map(stand => (
                  <option key={stand.code} value={stand.code}>
                    {stand.name} ({stand.count})
                  </option>
                ))}
              </select>
            </div>
            {/* [assim-mesmo] Filtro de conferência: só cadastros capturados sem validação */}
            <div className="flex items-end">
              <label className={`flex items-center gap-2 px-4 py-3 rounded-lg cursor-pointer text-sm whitespace-nowrap ${
                faceUnvalidatedOnly
                  ? 'bg-orange-100 text-orange-800 border border-orange-300'
                  : darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-700'
              }`} title="Mostrar só os cadastros com foto capturada sem validação automática">
                <input
                  type="checkbox"
                  checked={faceUnvalidatedOnly}
                  onChange={(e) => setFaceUnvalidatedOnly(e.target.checked)}
                  className="accent-orange-500"
                />
                ⚠ Só sem validação
              </label>
            </div>
            {/* Excluídos pelo gestor do stand: fora da lista por padrão, mas
                visíveis sob demanda — é o que explica um CPF bloqueado. */}
            <div className="flex items-end">
              <label className={`flex items-center gap-2 px-4 py-3 rounded-lg cursor-pointer text-sm whitespace-nowrap ${
                showRemoved
                  ? 'bg-gray-200 text-gray-800 border border-gray-400'
                  : darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-700'
              }`} title="Mostrar também quem foi excluído pelo responsável do stand (sem foto e sem documentos)">
                <input
                  type="checkbox"
                  checked={showRemoved}
                  onChange={(e) => setShowRemoved(e.target.checked)}
                  className="accent-gray-500"
                />
                🗑 Mostrar excluídos pelo gestor
              </label>
            </div>
            <button
              onClick={() => {
                setSearchTerm('')
                setSelectedStand('all')
                setFaceUnvalidatedOnly(false)
                setShowRemoved(false)
              }}
              className={`px-4 py-3 rounded-lg transition-colors text-sm whitespace-nowrap ${
                darkMode
                  ? 'bg-gray-700 text-gray-200 hover:bg-gray-600'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
              title="Limpar filtros"
            >
              🧹 Limpar
            </button>
          </div>
        </div>

        {/* Results Summary */}
        <div className={`rounded-lg shadow-sm p-4 mb-6 ${darkMode ? 'bg-gray-800' : 'bg-white'}`}>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-6 w-full sm:w-auto">
              <p className={`text-sm ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                Mostrando <strong>{filteredParticipants.length}</strong> registros
                {loading && <span className="ml-2 text-blue-500">🔄 Carregando...</span>}
              </p>
              <div className="flex flex-wrap gap-3 text-xs sm:text-sm">
                <span className="text-green-600 whitespace-nowrap">
                  ✅ Aprovados: <strong>{filteredParticipants.filter(p => p.approvalStatus === 'approved').length}</strong>
                </span>
                <span className="text-yellow-600 whitespace-nowrap">
                  ⏳ Pendentes: <strong>{filteredParticipants.filter(p => !p.approvalStatus || p.approvalStatus === 'pending').length}</strong>
                </span>
                <span className="text-red-600 whitespace-nowrap">
                  ❌ Rejeitados: <strong>{filteredParticipants.filter(p => p.approvalStatus === 'rejected').length}</strong>
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 w-full sm:w-auto">
              <button
                onClick={() => {
                  const approvedIds = filteredParticipants
                    .filter(p => p.approvalStatus === 'approved')
                    .map(p => p.id)
                  setSelectedParticipants(new Set(approvedIds))
                }}
                className="text-xs sm:text-sm bg-green-600 text-white px-3 py-2 rounded hover:bg-green-700 whitespace-nowrap"
                title="Selecionar todos os aprovados visíveis"
              >
                ✅ Sel. Aprovados
              </button>
              {selectedParticipants.size > 0 && (
                <>
                  <button
                    onClick={() => setSelectedParticipants(new Set())}
                    className="text-xs sm:text-sm bg-gray-400 text-white px-3 py-2 rounded hover:bg-gray-500 whitespace-nowrap"
                  >
                    ✖ Limpar ({selectedParticipants.size})
                  </button>
                  <button
                    onClick={() => handlePrintLabelsPDF(Array.from(selectedParticipants))}
                    disabled={printingLabels}
                    className="text-xs sm:text-sm bg-purple-600 text-white px-3 py-2 rounded hover:bg-purple-700 whitespace-nowrap disabled:opacity-50"
                    title="Imprimir etiquetas 100×40mm (Elgin L42 Pro)"
                  >
                    {printingLabels ? '⏳ Gerando PDF...' : `🏷️ Imprimir etiquetas (${selectedParticipants.size})`}
                  </button>
                </>
              )}
              <button
                onClick={() => loadParticipants()}
                className="text-xs sm:text-sm bg-mega-500 text-white px-3 py-2 rounded hover:bg-mega-600 whitespace-nowrap"
                disabled={loading}
              >
                🔄 Atualizar
              </button>
              <a
                href={`/admin/eventos/${eventSlug}/stands`}
                className="text-xs sm:text-sm bg-green-600 text-white px-3 py-2 rounded hover:bg-green-700 whitespace-nowrap inline-flex items-center"
              >
                🏪 Gerenciar Stands
              </a>
              <a
                href={`/admin/eventos/${eventSlug}/terminais`}
                className="text-xs sm:text-sm bg-slate-700 text-white px-3 py-2 rounded hover:bg-slate-800 whitespace-nowrap inline-flex items-center"
              >
                📡 Saúde do Sync
              </a>
            </div>
          </div>
        </div>

        {/* Resumo do sync: resposta de relance a "está tudo indo?", sem navegar.
            A tela cheia (comparação entre terminais) fica a um clique. */}
        <SyncResumo eventSlug={eventSlug} darkMode={darkMode} />

        {/* Participants Table */}
        <div className={`rounded-lg shadow-sm overflow-hidden ${darkMode ? 'bg-gray-800' : 'bg-white'}`}>
          <div className="overflow-x-auto">
            <table
              className="min-w-full table-auto tabela-ancorada"
              /* A cor do divisor viaja por variável porque esta tela troca de tema
                 por estado do React, não pela variante `dark:` do Tailwind. */
              style={{ ['--divisor' as any]: darkMode ? '#374151' : '#e5e7eb' }}
            >
              <thead className={darkMode ? 'bg-gray-700' : 'bg-gray-50'}>
                <tr>
                  <th className="px-2 md:px-4 py-3 w-8">
                    <input
                      type="checkbox"
                      className="rounded"
                      checked={selectedParticipants.size > 0 && filteredParticipants.every(p => selectedParticipants.has(p.id))}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedParticipants(new Set(filteredParticipants.map(p => p.id)))
                        } else {
                          setSelectedParticipants(new Set())
                        }
                      }}
                      title="Selecionar todos"
                    />
                  </th>
                  <th className={`text-left px-2 md:px-4 py-3 font-semibold text-xs md:text-sm ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>Face</th>
                  <th className={`text-left px-2 md:px-4 py-3 font-semibold text-xs md:text-sm ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>Nome</th>
                  <th className={`text-left px-2 md:px-4 py-3 font-semibold text-xs md:text-sm ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>CPF</th>
                  <th className={`text-left px-2 md:px-4 py-3 font-semibold text-xs md:text-sm hidden sm:table-cell ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>Status</th>
                  <th className={`text-left px-2 md:px-4 py-3 font-semibold text-xs md:text-sm hidden md:table-cell ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>Stand</th>
                  <th className={`px-2 md:px-4 py-3 font-semibold text-xs md:text-sm text-center hidden lg:table-cell ${darkMode ? 'text-gray-300' : 'text-gray-700'}`} title="E-mail — clique no ícone para escrever"><EnvelopeIcon className="w-4 h-4 mx-auto" aria-label="E-mail" /></th>
                  <th className={`px-2 md:px-4 py-3 font-semibold text-xs md:text-sm text-center hidden lg:table-cell ${darkMode ? 'text-gray-300' : 'text-gray-700'}`} title="Telefone — clique no ícone para abrir o WhatsApp"><IconeWhatsApp className="w-4 h-4 mx-auto" /></th>
                  <th className={`text-left px-2 md:px-4 py-3 font-semibold text-xs md:text-sm hidden lg:table-cell ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>Status da face</th>
                  <th className={`text-left px-2 md:px-4 py-3 font-semibold text-xs md:text-sm hidden lg:table-cell ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>Cadastrado em</th>
                  <th
                    /* ANCORADA a partir de sm:. No celular (<640px) ela NÃO gruda:
                       uma coluna fixa come 25-30% de uma tela de 360px, e é
                       justamente o espaço de Nome e CPF, que é o que se lê para
                       decidir. Lá a coluna já cabe, porque os botões viram emoji. */
                    className={`text-left px-2 md:px-4 py-3 font-semibold text-xs md:text-sm whitespace-nowrap sm:sticky sm:right-0 sm:z-20 sm:shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.25)] ${darkMode ? 'text-gray-300 bg-gray-700' : 'text-gray-700 bg-gray-50'}`}
                  >
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredParticipants.map((participant) => (
                  <tr key={participant.id} className={`group/linha ${darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-50'}`}>
                    <td className="px-2 md:px-4 py-3">
                      <input
                        type="checkbox"
                        className="rounded"
                        checked={selectedParticipants.has(participant.id)}
                        onChange={(e) => {
                          const next = new Set(selectedParticipants)
                          if (e.target.checked) next.add(participant.id)
                          else next.delete(participant.id)
                          setSelectedParticipants(next)
                        }}
                      />
                    </td>
                    <td className="px-2 md:px-4 py-3">
                      <div className="flex items-center">
                        {participant.temFoto !== false && participant.status !== 'removed' ? (
                          // Mesmo tamanho com ou sem a miniatura: enquanto ela não
                          // chega (rede ruim da feira), aparecem as iniciais no
                          // lugar — sem buraco, sem pulo de layout, e o botão já
                          // abre o participante. O ref é o que faz a linha pedir a
                          // miniatura só quando está na tela (useMiniaturas).
                          <button
                            ref={refMiniatura(participant.id)}
                            onClick={() => setViewingImage(participant)}
                            className="relative group shrink-0 w-8 h-8 md:w-10 md:h-10 rounded-full overflow-hidden bg-gray-200 border-2 border-gray-200 hover:border-mega-500 transition-colors flex items-center justify-center"
                            title={`Ver foto e detalhes de ${participant.name}`}
                          >
                            {miniaturas[participant.id] ? (
                              <img
                                src={miniaturas[participant.id]}
                                alt={`Foto de ${participant.name}`}
                                width={40}
                                height={40}
                                decoding="async"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-[10px] md:text-xs font-semibold text-gray-500 select-none" aria-hidden="true">
                                {participant.name.split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                              </span>
                            )}
                          </button>
                        ) : (
                          <button
                            onClick={() => setViewingImage(participant)}
                            className="w-8 h-8 md:w-10 md:h-10 bg-gray-200 rounded-full flex items-center justify-center hover:bg-gray-300 transition-colors"
                            title="Ver detalhes e documentos"
                          >
                            <span className="text-gray-400 text-xs">👤</span>
                          </button>
                        )}
                      </div>
                    </td>
                    <td className={`px-2 md:px-4 py-3 text-xs md:text-sm ${darkMode ? 'text-gray-100' : 'text-gray-900'}`}>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{participant.name}</span>
                        {/* Risco de face JUNTO AO NOME, de propósito: o badge detalhado
                            vive na coluna "Face", que é `hidden lg:table-cell` — em
                            tablet e celular ela some, mas o botão Aprovar continua lá.
                            Quem aprova numa tela pequena não via aviso nenhum. */}
                        {riscoDeFace(participant) && (
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border whitespace-nowrap ${
                              riscoDeFace(participant) === 'nao-validada'
                                ? 'bg-red-100 text-red-700 border-red-200'
                                : 'bg-amber-100 text-amber-800 border-amber-200'
                            }`}
                            title={tituloRiscoDeFace(participant)}
                          >
                            {riscoDeFace(participant) === 'nao-validada'
                              ? '⚠ Foto não validada'
                              : `⚠ ${participant.faceInterocularPx}px`}
                          </span>
                        )}
                        {participant.credentialPrinted && (
                          <span
                            className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-green-100 text-green-700 border border-green-200 whitespace-nowrap"
                            title={`Impresso em ${new Date(participant.credentialPrintedAt!).toLocaleString('pt-BR')}`}
                          >
                            🖨️ Impresso
                          </span>
                        )}
                      </div>
                    </td>
                    <td className={`px-2 md:px-4 py-3 font-mono text-xs md:text-sm ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>{participant.cpf}</td>
                    <td className="px-2 md:px-4 py-3 hidden sm:table-cell">
                      {participant.status === 'removed' ? (
                        // Substitui o status de aprovação: para um removido, o que
                        // importa é que ele saiu — e por quem, para o admin saber
                        // com quem falar antes de liberar o CPF.
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-200 text-gray-700"
                          title={textoRemocao(participant.removal)}
                        >
                          🗑 {textoRemocao(participant.removal)}
                        </span>
                      ) : participant.approvalStatus === 'approved' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                          ✅ Aprovado
                        </span>
                      ) : participant.approvalStatus === 'rejected' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                          ❌ Rejeitado
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                          ⏳ Pendente
                        </span>
                      )}
                    </td>
                    <td className="px-2 md:px-4 py-3 hidden md:table-cell">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        🏪 {(participant as any).standName || participant.customData?.standCode || participant.customData?.estande || '-'}
                      </span>
                    </td>
                    {/* E-mail como ÍCONE, não como texto: o endereço por
                        extenso dava à coluna a largura de um e-mail inteiro
                        (~240px) para uma informação que quase nunca se lê —
                        se usa. O endereço continua acessível no `title` e na
                        busca, que filtra por e-mail (ver filteredParticipants). */}
                    <td className={`px-2 md:px-4 py-3 text-sm text-center hidden lg:table-cell ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                      {participant.email ? (
                        <a
                          href={`mailto:${participant.email}`}
                          className="inline-flex text-blue-600 hover:text-blue-800"
                          title={`Escrever para ${participant.email}`}
                          aria-label={`Escrever para ${participant.email}`}
                        >
                          <EnvelopeIcon className="w-5 h-5" />
                        </a>
                      ) : (
                        <span className={darkMode ? 'text-gray-600' : 'text-gray-300'} title="Sem e-mail cadastrado">—</span>
                      )}
                    </td>
                    {/* Telefone como ÍCONE, mesmo tratamento do e-mail: o que se
                        faz aqui é ABRIR a conversa, não ler o número — que
                        continua no `title` e na busca.

                        O link usa `digitosDoTelefone` em vez de um
                        `replace(/\D/g,'')` cru: as linhas antigas guardam coisas
                        como "+55 51 99988-7766" (o link de edição gravava sem
                        normalizar até 14/09/2026), e prefixar 55 no que já vinha
                        com o 55 do país produzia wa.me/555551999887766 — uma
                        conversa que não existe. */}
                    <td className={`px-2 md:px-4 py-3 text-sm text-center hidden lg:table-cell ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                      {participant.phone ? (
                        <a
                          href={`https://wa.me/${numeroWhatsAppEstrangeiro(participant.phone) ?? `55${digitosDoTelefone(participant.phone)}`}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex text-green-600 hover:text-green-800"
                          title={`Abrir WhatsApp — ${exibirTelefone(participant.phone)}`}
                          aria-label={`Abrir WhatsApp de ${participant.name}`}
                        >
                          <IconeWhatsApp />
                        </a>
                      ) : (
                        <span className={darkMode ? 'text-gray-600' : 'text-gray-300'} title="Sem telefone cadastrado">—</span>
                      )}
                    </td>
                    <td className={`px-2 md:px-4 py-3 text-sm hidden lg:table-cell ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                      {(() => {
                        // ── O ESTADO REAL VEM PRIMEIRO ────────────────────────
                        // Até 04/09/2026 esta coluna mostrava só a NOSSA validação
                        // (distância interocular) e mentia em dois casos:
                        //   · quem não tinha foto nenhuma aparecia "Não medida",
                        //     que sugere que existe foto e ninguém mediu
                        //   · quem o equipamento RECUSOU aparecia "Válida" — foi o
                        //     caso de 4 pessoas do Expofest, com a foto reprovada
                        //     nos quatro terminais e a tela dizendo que estava ok
                        //
                        // A ordem abaixo é a mesma de lib/participants/recaptura.ts:
                        // fato (não tem foto) → veredito do equipamento → o que
                        // nós achamos. Quem opera precisa da conclusão, não da
                        // medida.
                        const sync = participant.sync
                        if (participant.temFoto === false) {
                          return <span className="px-2 py-0.5 rounded text-xs bg-red-100 text-red-700 font-medium" title="Não há foto no cadastro. A pessoa não entra no evento.">Sem foto</span>
                        }
                        if (sync && sync.falhas > 0) {
                          return <span className="px-2 py-0.5 rounded text-xs bg-red-100 text-red-700 font-medium" title={`O equipamento recusou esta foto em ${sync.falhas} terminal(is). Só recaptura resolve.`}>Recusada pelo equipamento</span>
                        }
                        if (sync && sync.desatualizadas > 0) {
                          return <span className="px-2 py-0.5 rounded text-xs bg-amber-100 text-amber-800" title="O terminal está com uma foto ANTERIOR à do cadastro. Aguardando reenvio.">Foto antiga no terminal</span>
                        }
                        if (sync && sync.sincronizadas > 0) {
                          return <span className="px-2 py-0.5 rounded text-xs bg-green-100 text-green-700" title={`Foto aceita e presente em ${sync.sincronizadas} terminal(is).`}>No terminal ({sync.sincronizadas})</span>
                        }
                        if (sync && sync.pendentes > 0) {
                          return <span className="px-2 py-0.5 rounded text-xs bg-blue-100 text-blue-700" title="Na fila para ir aos terminais.">Aguardando envio</span>
                        }
                        // Sem linha de sync. Os dois casos são MUITO diferentes:
                        //
                        //   pendente  → normal. A aprovação é que dispara o envio,
                        //     então não ter linha ainda é o esperado. São a maioria
                        //     (187 de 660 em 04/09) e chamá-los de "Não enviada"
                        //     afogaria a anomalia real no ruído.
                        //
                        //   APROVADO sem linha → ANOMALIA. Alguém liberado cujo
                        //     rosto não foi nem enfileirado: ou o fan-out não rodou,
                        //     ou o evento não tem terminal alocado com janela
                        //     vigente. É falha silenciosa — a pessoa parece pronta
                        //     e para no portão. "Não enviada" existe para ser raro
                        //     e chamar atenção.
                        if (participant.approvalStatus === 'pending') {
                          return <span className="px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-500" title="Normal: o envio aos terminais acontece na aprovação.">Aguardando aprovação</span>
                        }
                        return <span className="px-2 py-0.5 rounded text-xs bg-red-100 text-red-700 font-medium" title="APROVADO mas o rosto não foi enfileirado para nenhum terminal. Verificar alocação de terminal do evento e o fan-out.">Não enviada</span>
                      })()}
                      {/* A NOSSA validação vira informação SECUNDÁRIA: ela não
                          previu nenhuma das recusas do equipamento (47 de 47
                          marcadas como risco foram aceitas), então não pode
                          ocupar o lugar da conclusão. Continua visível porque é
                          a única pista sobre reconhecimento AO VIVO, que os
                          dados de sync não medem. */}
                      {participant.temFoto !== false && participant.faceStatus === 'too_small' && (
                        <span className="ml-1 px-2 py-0.5 rounded text-xs bg-amber-100 text-amber-700" title="Rosto perto do piso da medição: o equipamento aceita, mas o reconhecimento ao vivo pode falhar.">Rosto pequeno</span>
                      )}
                      {participant.temFoto !== false && participant.faceStatus === 'no_face' && (
                        <span className="ml-1 px-2 py-0.5 rounded text-xs bg-orange-100 text-orange-700" title="O detector rodou e não encontrou rosto nesta foto.">Sem rosto</span>
                      )}
                      {/* [assim-mesmo] Capturado sem validação (detector morto) — tag de conferência */}
                      {participant.temFoto !== false && participant.faceUnvalidated && (
                        <span className="ml-1 px-2 py-0.5 rounded text-xs bg-orange-100 text-orange-700" title="Foto capturada sem validação automática: ninguém verificou se há um rosto.">⚠ Sem validação</span>
                      )}
                    </td>
                    <td className={`px-2 md:px-4 py-3 text-xs md:text-sm hidden lg:table-cell ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                      {new Date(participant.createdAt).toLocaleString('pt-BR')}
                    </td>
                    <td
                      /* O fundo opaco e o group-hover não são enfeite: a célula
                         ancorada passa POR CIMA do resto da linha durante a
                         rolagem, então precisa de fundo próprio — e precisa
                         acompanhar o hover da linha, senão fica de outra cor. */
                      className={`px-2 md:px-4 py-3 sm:sticky sm:right-0 sm:z-10 sm:shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.25)] ${darkMode ? 'bg-gray-800 group-hover/linha:bg-gray-700' : 'bg-white group-hover/linha:bg-gray-50'}`}
                    >
                      {/* COLUNA ESTREITA DE PROPÓSITO.
                          Com Aprovar, Rejeitar, Editar, Excluir, Etiqueta e QR
                          lado a lado — e com rótulo por extenso a partir de
                          640px — só esta célula passava de 600px. A tabela
                          estourava a largura da tela e as Ações, sendo a última
                          coluna, ficavam além da borda direita. A rolagem
                          horizontal existia (o contêiner tem overflow-x-auto),
                          mas rolagem que não se anuncia ninguém descobre.

                          Aprovar e Rejeitar ficam FORA do menu de propósito:
                          não existe aprovação em massa, então a aprovação é
                          linha a linha e é o que mais se faz nesta tela.
                          Enterrá-la no menu dobraria o número de toques no
                          trabalho do dia — no celular, que é onde ele acontece. */}
                      <div className="flex items-center justify-start gap-1 md:gap-2 flex-wrap">
                        {/* Removido: a única ação que faz sentido é trazer de
                            volta. Aprovar/rejeitar quem saiu não significa nada,
                            e é o CPF dele que bloqueia o recadastro. Fica inline
                            porque é a ação única deste estado — ela substitui
                            Aprovar/Rejeitar, não concorre com eles. */}
                        {participant.status === 'removed' && (
                          <button
                            onClick={() => handleReativar(participant)}
                            className="px-2 md:px-3 py-1 bg-emerald-100 text-emerald-700 hover:bg-emerald-200 rounded text-xs font-medium transition-colors whitespace-nowrap"
                            title="Trazer de volta para a equipe (ocupa uma vaga; a pessoa precisará de foto nova)"
                          >
                            <span className="sm:hidden">↩</span>
                            <span className="hidden sm:inline">↩ Trazer de volta</span>
                          </button>
                        )}
                        {participant.status !== 'removed' && participant.approvalStatus !== 'approved' && (
                          <button
                            onClick={() => handleApprove(participant)}
                            className="px-2 md:px-3 py-1 bg-green-100 text-green-700 hover:bg-green-200 rounded text-xs font-medium transition-colors whitespace-nowrap"
                            title="Aprovar participante"
                          >
                            <span className="sm:hidden">✅</span>
                            <span className="hidden sm:inline">✅ Aprovar</span>
                          </button>
                        )}
                        {participant.status !== 'removed' && participant.approvalStatus !== 'rejected' && (
                          <button
                            onClick={() => handleReject(participant)}
                            className="px-2 md:px-3 py-1 bg-orange-100 text-orange-700 hover:bg-orange-200 rounded text-xs font-medium transition-colors whitespace-nowrap"
                            title="Rejeitar participante"
                          >
                            <span className="sm:hidden">❌</span>
                            <span className="hidden sm:inline">❌ Rejeitar</span>
                          </button>
                        )}
                        <button
                          onClick={(e) => abrirMenuAcoes(e, participant)}
                          aria-haspopup="menu"
                          aria-expanded={menuAcoes?.participant.id === participant.id}
                          className={`px-3 py-1 rounded text-sm font-bold leading-5 transition-colors ${
                            menuAcoes?.participant.id === participant.id
                              ? 'bg-gray-300 text-gray-900'
                              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                          }`}
                          title="Mais ações: editar, etiqueta, QR e excluir"
                        >
                          ⋯
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filteredParticipants.length === 0 && (
            <div className="text-center py-12">
              <div className="text-4xl mb-4">😔</div>
              <p className={darkMode ? 'text-gray-300' : 'text-gray-500'}>Nenhum registro encontrado</p>
            </div>
          )}
        </div>

        {/* MENU "⋯" DA COLUNA AÇÕES.
            Renderizado aqui, fora da tabela, e com position: fixed — dentro da
            célula ele seria recortado pelo overflow-x-auto do contêiner. */}
        {menuAcoes && (
          <>
            {/* Fundo invisível: fecha ao tocar em qualquer lugar. No celular é
                o gesto natural, e sem ele o menu só fecharia agindo. */}
            <div
              className="fixed inset-0 z-40"
              onClick={() => setMenuAcoes(null)}
              aria-hidden="true"
            />
            <div
              role="menu"
              className={`fixed z-50 w-52 rounded-lg shadow-xl border py-1 ${
                darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'
              }`}
              style={{ top: menuAcoes.top, right: menuAcoes.right }}
            >
              <div className={`px-4 py-2 text-xs truncate border-b ${
                darkMode ? 'text-gray-400 border-gray-700' : 'text-gray-500 border-gray-200'
              }`}>
                {menuAcoes.participant.name}
              </div>

              <button
                role="menuitem"
                onClick={() => { const p = menuAcoes.participant; setMenuAcoes(null); handleEdit(p) }}
                className={classeItemMenu()}
              >
                ✏️ Editar
              </button>

              <button
                role="menuitem"
                onClick={() => { const id = menuAcoes.participant.id; setMenuAcoes(null); handlePrintLabelsPDF([id]) }}
                className={classeItemMenu()}
                title={menuAcoes.participant.credentialPrinted
                  ? `Já impressa em ${new Date(menuAcoes.participant.credentialPrintedAt!).toLocaleString('pt-BR')} — clique para reimprimir`
                  : 'Imprimir etiqueta 100×40mm'}
              >
                {menuAcoes.participant.credentialPrinted ? '✅ Reimprimir etiqueta' : '🏷️ Imprimir etiqueta'}
              </button>

              <a
                role="menuitem"
                href={`/api/export/qrcodes?participantId=${menuAcoes.participant.id}&format=png`}
                download
                onClick={() => setMenuAcoes(null)}
                className={`block ${classeItemMenu()}`}
                title="Baixar QR Code PNG"
              >
                📱 Baixar QR Code
              </a>

              <div className={`my-1 border-t ${darkMode ? 'border-gray-700' : 'border-gray-200'}`} />

              {/* Destrutiva por último e destacada: no menu ela perde a
                  separação por cor que tinha na linha. */}
              <button
                role="menuitem"
                onClick={() => { const id = menuAcoes.participant.id; setMenuAcoes(null); handleDelete(id) }}
                className={classeItemMenu(true)}
              >
                🗑️ Excluir
              </button>
            </div>
          </>
        )}

        {/* Edit Modal */}
        {editingParticipant && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white text-gray-900 rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">
                ✏️ Editar Participante
              </h3>

              {/* Display participant image if available */}
              {(fotosCheias[editingParticipant.id] || miniaturas[editingParticipant.id]) && (
                <div className="mb-4 text-center">
                  <img
                    src={fotosCheias[editingParticipant.id] || miniaturas[editingParticipant.id]}
                    alt={`Foto de ${editingParticipant.name}`}
                    className="w-32 h-32 rounded-full object-cover mx-auto border-4 border-gray-200 shadow-lg"
                  />
                  <p className="text-sm text-gray-500 mt-2">
                    {fotosCheias[editingParticipant.id] ? 'Foto do participante' : 'Carregando foto em tamanho cheio…'}
                  </p>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Nome
                  </label>
                  <input
                    type="text"
                    value={editingParticipant.name || ''}
                    onChange={(e) => setEditingParticipant({
                      ...editingParticipant,
                      name: e.target.value
                    })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-mega-500 bg-white text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    CPF
                  </label>
                  <input
                    type="text"
                    value={editingParticipant.cpf || ''}
                    onChange={(e) => setEditingParticipant({
                      ...editingParticipant,
                      cpf: e.target.value
                    })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-mega-500 bg-white text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Stand
                  </label>
                  <input
                    type="text"
                    value={(editingParticipant as any).standName || editingParticipant.customData?.standCode || editingParticipant.customData?.estande || ''}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-mega-500 bg-gray-100"
                    readOnly
                  />
                </div>


                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Email
                  </label>
                  <input
                    type="email"
                    value={editingParticipant.email || ''}
                    onChange={(e) => setEditingParticipant({
                      ...editingParticipant,
                      email: e.target.value
                    })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-mega-500 bg-white text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Telefone
                  </label>
                  <input
                    type="tel"
                    value={editingParticipant.phone || ''}
                    onChange={(e) => setEditingParticipant({
                      ...editingParticipant,
                      phone: e.target.value
                    })}
                    placeholder="(11) 99999-9999"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-mega-500 bg-white text-gray-900"
                  />
                </div>

                {/* Custom Fields Summary */}
                {editingParticipant.customData && Object.keys(editingParticipant.customData).some(k => !k.startsWith('__')) && (
                  <div className="col-span-1">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      📋 Campos Personalizados
                    </label>
                    <div className="bg-gray-50 rounded-lg p-3 space-y-2 max-h-40 overflow-y-auto">
                      {/* [assim-mesmo] Oculta chaves reservadas (__faceUnvalidated etc.) da lista de campos */}
                      {Object.entries(editingParticipant.customData).filter(([key]) => !key.startsWith('__')).map(([key, value]) => {
                        // Check if value is a file path
                        if (typeof value === 'string' && value.startsWith('/uploads/')) {
                          const filename = value.split('/').pop()
                          return (
                            <div key={key} className="flex justify-between text-sm">
                              <span className="font-medium text-gray-600 capitalize">
                                {key.replace(/_/g, ' ')}:
                              </span>
                              <a
                                href={`/api${value}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-mega-600 hover:text-mega-700 underline flex items-center gap-1"
                              >
                                📎 {filename}
                              </a>
                            </div>
                          )
                        }
                        return (
                          <div key={key} className="flex justify-between text-sm">
                            <span className="font-medium text-gray-600 capitalize">
                              {key.replace(/_/g, ' ')}:
                            </span>
                            <span className="text-gray-800">{String(value) || '-'}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* WhatsApp Communication Section */}
                <div className="border-t pt-4 mt-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    💬 Comunicação via WhatsApp
                  </label>

                  {/* Production URL Toggle */}
                  <div className="mb-3 p-3 bg-gray-50 rounded-lg">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={(editingParticipant as any).useProductionUrl || false}
                        onChange={(e) => {
                          setEditingParticipant({
                            ...editingParticipant,
                            useProductionUrl: e.target.checked
                          } as any)
                        }}
                        className="w-4 h-4 text-green-600 rounded focus:ring-2 focus:ring-green-500"
                      />
                      <span className="text-xs font-medium text-gray-700">
                        🌐 Usar domínio de produção (WhatsApp)
                      </span>
                    </label>
                    <p className="text-xs text-gray-500 mt-1 ml-6">
                      {(editingParticipant as any).useProductionUrl
                        ? '✅ Links serão clicáveis no WhatsApp'
                        : '⚠️ localhost não é clicável no WhatsApp'}
                    </p>
                  </div>

                  {/* Quick Message Templates */}
                  <div className="mb-3">
                    <p className="text-xs text-gray-500 mb-2">Templates rápidos:</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const eventName = event?.name || 'evento'
                          const updateUrl = await ensureEditLink()
                          const message = `Olá ${editingParticipant.name.split(' ')[0]}, detectamos um problema com a foto do seu cadastro na *${eventName}*.\n\n📸 Por favor, acesse o link abaixo para enviar uma nova foto:\n\n${updateUrl}\n\nSeu cadastro será atualizado automaticamente.`
                          setEditingParticipant({...editingParticipant, whatsappMessage: message})
                        }}
                        className="px-3 py-2 bg-blue-50 text-blue-700 rounded text-xs hover:bg-blue-100 transition-colors"
                      >
                        📸 Nova Foto
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const eventName = event?.name || 'evento'
                          const updateUrl = await ensureEditLink()
                          const message = `Olá ${editingParticipant.name.split(' ')[0]}, precisamos de um novo documento para completar seu cadastro na *${eventName}*.\n\n📄 Por favor, acesse o link abaixo para enviar:\n\n${updateUrl}\n\nSeu cadastro será atualizado automaticamente.`
                          setEditingParticipant({...editingParticipant, whatsappMessage: message})
                        }}
                        className="px-3 py-2 bg-green-50 text-green-700 rounded text-xs hover:bg-green-100 transition-colors"
                      >
                        📄 Novo Documento
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const eventName = event?.name || 'evento'
                          const message = `Olá ${editingParticipant.name.split(' ')[0]}, seu cadastro na *${eventName}* foi aprovado com sucesso! ✅\n\nAguardamos você na ${eventName}!`
                          setEditingParticipant({...editingParticipant, whatsappMessage: message})
                        }}
                        className="px-3 py-2 bg-green-50 text-green-700 rounded text-xs hover:bg-green-100 transition-colors"
                      >
                        ✅ Aprovado
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const eventName = event?.name || 'evento'
                          const updateUrl = await ensureEditLink()
                          const message = `Olá ${editingParticipant.name.split(' ')[0]}, precisamos que você atualize alguns dados do seu cadastro na *${eventName}*.\n\n📝 Acesse o link abaixo:\n\n${updateUrl}\n\nObrigado!`
                          setEditingParticipant({...editingParticipant, whatsappMessage: message})
                        }}
                        className="px-3 py-2 bg-yellow-50 text-yellow-700 rounded text-xs hover:bg-yellow-100 transition-colors"
                      >
                        ⚠️ Atualizar Dados
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const updateUrl = await ensureEditLink()
                          setEditingParticipant({...editingParticipant, whatsappMessage: updateUrl})
                        }}
                        className="px-3 py-2 bg-indigo-50 text-indigo-700 rounded text-xs hover:bg-indigo-100 transition-colors"
                      >
                        🔗 Apenas Link
                      </button>
                    </div>
                  </div>

                  {/* Custom Message Input */}
                  <div className="mb-3">
                    <label className="block text-xs text-gray-600 mb-1">
                      Mensagem personalizada:
                    </label>
                    <textarea
                      value={(editingParticipant as any).whatsappMessage || ''}
                      onChange={(e) => setEditingParticipant({
                        ...editingParticipant,
                        whatsappMessage: e.target.value
                      } as any)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm bg-white text-gray-900"
                      rows={4}
                      placeholder="Digite sua mensagem aqui..."
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      {(editingParticipant as any).whatsappMessage?.length || 0} caracteres
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="space-y-2">
                    {/* Send WhatsApp Button */}
                    <button
                      type="button"
                      onClick={() => {
                        const phone = editingParticipant.phone?.replace(/\D/g, '') || ''
                        const message = (editingParticipant as any).whatsappMessage || `Olá ${editingParticipant.name}!`

                        if (!phone) {
                          alert('Telefone não cadastrado para este participante!')
                          return
                        }

                        // Gravado com código de outro país: usa o dele. Senão é Brasil, e aí 55 no
                        // começo só é o código do país com mais de 11 dígitos: até 11 é DDD +
                        // número, e 55 também é DDD (noroeste do RS).
                        const formattedPhone = numeroWhatsAppEstrangeiro(editingParticipant.phone) ??
                          (phone.startsWith('55') && phone.length > 11 ? phone : `55${phone}`)

                        // Encode message for URL
                        const encodedMessage = encodeURIComponent(message)

                        // Open WhatsApp Web
                        window.open(
                          `https://wa.me/${formattedPhone}?text=${encodedMessage}`,
                          '_blank'
                        )
                      }}
                      disabled={!editingParticipant.phone}
                      className="w-full py-2 bg-green-500 text-white rounded-lg font-semibold hover:bg-green-600 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      <span>📱 Enviar via WhatsApp</span>
                    </button>

                    {/* Direct Link Actions */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const updateUrl = await ensureEditLink()
                          navigator.clipboard.writeText(updateUrl).then(() => {
                            alert('✅ Link copiado! Cole no WhatsApp ou onde desejar.')
                          }).catch(() => {
                            alert('❌ Erro ao copiar. Tente novamente.')
                          })
                        }}
                        className="py-2 bg-blue-500 text-white rounded-lg text-xs font-semibold hover:bg-blue-600 transition-colors flex items-center justify-center gap-1"
                      >
                        <span>📋 Copiar Link</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const updateUrl = await ensureEditLink()
                          window.open(updateUrl, '_blank')
                        }}
                        className="py-2 bg-purple-500 text-white rounded-lg text-xs font-semibold hover:bg-purple-600 transition-colors flex items-center justify-center gap-1"
                      >
                        <span>🔗 Abrir Link</span>
                      </button>
                    </div>
                  </div>

                  {!editingParticipant.phone && (
                    <p className="text-xs text-red-500 mt-2 text-center">
                      ⚠️ Telefone não cadastrado
                    </p>
                  )}
                </div>
              </div>

              <div className="flex space-x-3 mt-6">
                <button
                  onClick={handleSave}
                  className="flex-1 py-2 bg-mega-500 text-white rounded-lg font-semibold hover:bg-mega-600"
                >
                  💾 Salvar
                </button>
                <button
                  onClick={() => setEditingParticipant(null)}
                  className="flex-1 py-2 bg-gray-200 text-gray-800 rounded-lg font-semibold hover:bg-gray-300"
                >
                  ❌ Cancelar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Image View Modal */}
        {viewingImage && (
          <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center p-4 z-50">
            {/* text-gray-900 no contêiner: o <body> do app é `text-white`
                (app/layout.tsx), e todo texto daqui sem cor própria herdava
                branco sobre fundo claro — "Status da face", "Registrado em" e
                "Consentimento" saíam ilegíveis. */}
            <div className="bg-white text-gray-900 rounded-lg max-w-5xl w-full max-h-[90vh] overflow-auto">
              <div className="p-6">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-xl font-semibold text-gray-800 mb-2">
                      🖼️ Imagem Facial - {viewingImage.name}
                    </h3>
                    <div className="text-sm text-gray-600 space-y-1">
                      <p><strong>CPF:</strong> {viewingImage.cpf}</p>
                      <p><strong>Stand:</strong> {(viewingImage as any).standName || viewingImage.customData?.standCode || viewingImage.customData?.estande || '-'}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setViewingImage(null)}
                    className="text-gray-400 hover:text-gray-600 text-2xl font-bold"
                  >
                    ×
                  </button>
                </div>

                {/* Two Column Layout */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Left Column - Facial Image */}
                  <div className="space-y-4">
                    <h4 className="font-semibold text-gray-800">📸 Foto Facial</h4>
                    {fotosCheias[viewingImage.id] || miniaturas[viewingImage.id] ? (
                      <div className="text-center">
                        <img
                          src={fotosCheias[viewingImage.id] || miniaturas[viewingImage.id]}
                          alt={`Foto facial de ${viewingImage.name}`}
                          className="w-full h-auto rounded-lg border border-gray-200 shadow-lg"
                          style={{ maxHeight: '400px', objectFit: 'contain' }}
                        />
                        {!fotosCheias[viewingImage.id] && (
                          <p className="text-sm text-gray-500 mt-2">Carregando foto em tamanho cheio…</p>
                        )}
                      </div>
                    ) : viewingImage.temFoto !== false && viewingImage.status !== 'removed' ? (
                      <div className="bg-gray-100 rounded-lg p-12 text-center">
                        <div className="text-6xl font-bold text-gray-400 mb-2">
                          {viewingImage.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                        </div>
                        <p className="text-sm text-gray-500">Carregando foto…</p>
                      </div>
                    ) : (
                      <div className="bg-purple-100 rounded-lg p-12 text-center">
                        <div className="text-6xl font-bold text-purple-600 mb-2">
                          {viewingImage.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                        </div>
                        <p className="text-sm text-gray-500">Imagem não disponível</p>
                      </div>
                    )}
                  </div>

                  {/* Right Column - Documents */}
                  <div className="space-y-4">
                    <h4 className="font-semibold text-gray-800">📄 Documentos Enviados</h4>
                    {(() => {
                      // Merge documents from both fields: documents and customData
                      const docsFromField = viewingImage.documents || {}
                      const docsFromCustomData = Object.fromEntries(
                        Object.entries(viewingImage.customData || {}).filter(([, v]: [string, any]) =>
                          v && typeof v === 'object' && v.imageData
                        )
                      )
                      const allDocs = { ...docsFromCustomData, ...docsFromField }
                      return Object.keys(allDocs).length > 0 ? (
                      <div className="space-y-3 max-h-[400px] overflow-y-auto">
                        {Object.entries(allDocs).map(([docType, docData]: [string, any]) => (
                          docData && (
                            <div key={docType} className="border rounded-lg p-3 hover:bg-gray-50">
                              <div className="flex items-start justify-between mb-2">
                                <div className="flex-1">
                                  <p className="font-medium text-gray-700">
                                    {docType === 'rg' ? '🆔 RG (Carteira de Identidade)' : 
                                     docType === 'cnh' ? '🚗 CNH (Carteira de Motorista)' : 
                                     docType === 'cpf_doc' ? '📋 Documento com CPF' :
                                     docType === 'foto_3x4' ? '📷 Foto 3x4' :
                                     docType === 'comprovante_residencia' ? '🏠 Comprovante de Residência' :
                                     docType.toUpperCase()}
                                  </p>
                                  {docData.timestamp && (
                                    <p className="text-xs text-gray-500 mt-1">
                                      Enviado: {new Date(docData.timestamp).toLocaleString('pt-BR')}
                                    </p>
                                  )}
                                </div>
                                {docData.imageData && (
                                  <button
                                    onClick={() => {
                                      const mimeMatch = docData.imageData.match(/^data:([^;]+);/)
                                      const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg'
                                      const extMap: Record<string, string> = {
                                        'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png',
                                        'image/gif': 'gif', 'image/webp': 'webp', 'application/pdf': 'pdf'
                                      }
                                      const ext = extMap[mime] || docData.fileName?.split('.').pop() || 'jpg'
                                      const base64 = docData.imageData.split(',')[1]
                                      const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
                                      const blob = new Blob([bytes], { type: mime })
                                      const url = URL.createObjectURL(blob)
                                      const link = document.createElement('a')
                                      link.href = url
                                      link.download = `${viewingImage.name.replace(/\s/g, '_')}_${docType}.${ext}`
                                      link.click()
                                      URL.revokeObjectURL(url)
                                    }}
                                    className="px-3 py-1 bg-blue-500 text-white text-xs rounded hover:bg-blue-600"
                                  >
                                    💾 Baixar
                                  </button>
                                )}
                              </div>
                              {docData.imageData && (
                                <div className="mt-2">
                                  {docData.imageData.startsWith('data:application/pdf') ? (
                                    <div
                                      className="w-full h-40 bg-red-50 border border-red-200 rounded flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-red-100"
                                      onClick={() => {
                                        const base64 = docData.imageData.split(',')[1]
                                        const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
                                        const blob = new Blob([bytes], { type: 'application/pdf' })
                                        const url = URL.createObjectURL(blob)
                                        window.open(url, '_blank')
                                      }}
                                      title="Clique para abrir o PDF"
                                    >
                                      <span className="text-4xl">📄</span>
                                      <span className="text-sm text-red-600 font-medium">PDF — Clique para abrir</span>
                                    </div>
                                  ) : (
                                    <img
                                      src={docData.imageData}
                                      alt={`${docType} de ${viewingImage.name}`}
                                      className="w-full h-40 object-cover rounded border cursor-pointer hover:opacity-90"
                                      onClick={() => {
                                        const win = window.open();
                                        if (win) {
                                          win.document.write(`<img src="${docData.imageData}" style="max-width:100%;" />`);
                                        }
                                      }}
                                      title="Clique para ampliar"
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          )
                        ))}
                      </div>
                    ) : (
                      <div className="bg-gray-100 rounded-lg p-8 text-center text-gray-500">
                        <div className="text-3xl mb-2">📭</div>
                        <p>Nenhum documento enviado</p>
                      </div>
                    )
                    })()}
                  </div>
                </div>

                {/* Image Info - Below the columns */}
                {viewingImage.temFoto !== false && viewingImage.status !== 'removed' && (
                  <div className="space-y-4 mt-6">

                    {/* Image Info */}
                    <div className="bg-gray-50 rounded-lg p-4">
                      <h4 className="font-semibold text-gray-800 mb-2">📊 Informações da Imagem:</h4>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="font-medium text-gray-600">Status:</span>
                          <br />
                          <span className="text-green-600">✅ Capturada com sucesso</span>
                        </div>
                        <div>
                          <span className="font-medium text-gray-600">Status da face:</span>
                          <br />
                          {viewingImage.faceStatus === 'valid' ? 'Válida'
                            : viewingImage.faceStatus === 'too_small' ? 'Rosto pequeno'
                            : viewingImage.faceStatus === 'no_face' ? 'Sem rosto'
                            : 'Não medida'}
                          {typeof viewingImage.faceInterocularPx === 'number' && viewingImage.faceInterocularPx > 0
                            ? ` (${viewingImage.faceInterocularPx}px)` : ''}
                        </div>
                        <div>
                          <span className="font-medium text-gray-600">Registrado em:</span>
                          <br />
                          {new Date(viewingImage.createdAt).toLocaleString('pt-BR')}
                        </div>
                        <div>
                          <span className="font-medium text-gray-600">Consentimento:</span>
                          <br />
                          {viewingImage.consentAccepted ? '✅ Aceito' : '❌ Não aceito'}
                        </div>
                      </div>
                    </div>

                    {/* Export Options */}
                    <div className="bg-mega-50 rounded-lg p-4 border border-mega-200">
                      <h4 className="font-semibold text-mega-800 mb-2">📤 Opções de Exportação:</h4>
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={`/api/export/participants/${viewingImage.id}/image?format=binary&download=true`}
                          className="inline-flex items-center px-3 py-1 bg-mega-500 text-white text-sm rounded hover:bg-mega-600 transition-colors"
                        >
                          💾 Download Imagem
                        </a>
                        <a
                          href={`/api/export/participants/${viewingImage.id}/image?format=metadata`}
                          target="_blank"
                          className="inline-flex items-center px-3 py-1 bg-feira-600 text-white text-sm rounded hover:bg-feira-700 transition-colors"
                        >
                          📋 Ver Metadados (JSON)
                        </a>
                        <a
                          href={`/api/export/participants?format=ultrathink&include_images=true`}
                          target="_blank"
                          className="inline-flex items-center px-3 py-1 bg-blue-500 text-white text-sm rounded hover:bg-blue-600 transition-colors"
                        >
                          🔗 API Ultrathink
                        </a>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-6 text-center">
                  <button
                    onClick={() => setViewingImage(null)}
                    className="px-6 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-colors"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer — só ações de super admin (Campos/Documentos + Logs).
            "Gerenciar Stands" foi para o topo; "Voltar para o Cadastro" e
            "Histórico de Aprovações" (redundante com Logs) foram removidos. */}
        {isSuperAdmin && (
          <div className="text-center mt-8 p-4 space-x-4">
            <button
              onClick={() => router.push(`/admin/eventos/${eventSlug}/fields`)}
              className="inline-flex items-center px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 transition-colors"
            >
              🔧 Gerenciar Campos e Documentos
            </button>
            <a
              href="/admin/logs"
              className="inline-flex items-center px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
            >
              📋 Ver Logs de Auditoria
            </a>
          </div>
        )}
      </div>
    </div>
  )
}