'use client';

import { useState, useEffect, use, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import StandLinksCell from '../../../../../components/admin/StandLinksCell';
import { registrationDeadlineLabel } from '../../../../../lib/event/registration-deadline';
import { textoRemocao } from '../../../../../lib/participants/removal-label';
import { useLocale, useTranslations } from 'next-intl';
import { useErroApi } from '../../../../../lib/i18n/erro-api-client';
import { colunasDoModelo, lerColuna } from '../../../../../lib/stands/planilha-modelo';
import { useFormatadorData } from '../../../../../lib/i18n/datas-client';

interface Participant {
  id: string;
  name: string;
  cpf: string;
  email?: string;
  phone?: string;
  createdAt: string;
  approvalStatus?: string;
  /** 'active' | 'removed' — removido = excluído pelo gestor do stand */
  status?: string;
  /** Presente só para removidos: quando e por quem (audit log) */
  removal?: { at: string | null; by: string | null } | null;
}

interface Stand {
  id: string;
  name: string;
  code: string;
  description?: string;
  maxRegistrations: number;
  currentCount?: number;
  availableSlots?: number;
  usagePercentage?: number;
  isFull?: boolean;
  eventId?: string;
  eventCode?: string;
  responsibleName?: string;
  responsibleEmail?: string;
  responsiblePhone?: string;
  location?: string;
  isActive: boolean;
  // Flags por scope (Fatia 4/6) — substituem o antigo hasActiveLink na UI
  hasRegisterLink?: boolean;
  hasManageLink?: boolean;
  registerGeneratedAt?: string | null;
  registerLastUsedAt?: string | null;
  manageGeneratedAt?: string | null;
  manageLastUsedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  participants?: Participant[];
  _count?: {
    participants: number;
  };
}

// Preview de importação (dry-run no cliente, ANTES de gravar)
interface ImportPreviewRow {
  rowNum: number;
  code: string;
  name: string;
  maxRegistrations: number | null;
  isActive: boolean;
  responsibleName: string;
  responsibleEmail: string;
  responsiblePhone: string;
  description: string;
  location: string;
  valid: boolean;
  error?: string;
  action: 'create' | 'update' | null; // null se inválida
}
interface ImportPreviewState {
  fileName: string;
  rows: ImportPreviewRow[];
}

interface StandStats {
  stands: Stand[];
  total: number;
  active: number;
  full: number;
  withoutRegistrations: number;
}

interface Event {
  id: string;
  name: string;
  slug: string;
  code: string;
  startDate?: string;
  /** Idioma das mensagens ao responsável (vem do país padrão do evento). */
  idiomaMensagens?: string;
  /** Prazo recomendado de cadastro definido no evento; vazio → calculado. */
  registrationDeadline?: string | null;
}

type OccupancyFilter = 'all' | 'empty' | 'partial' | 'full';

function getOccupancyStatus(stand: Stand, t: (chave: string) => string): { label: string; color: string; bg: string } {
  const count = stand.currentCount ?? 0;
  const pct = stand.usagePercentage ?? 0;
  if (count === 0) return { label: t('occ.semCadastro'), color: 'text-gray-700', bg: 'bg-gray-100' };
  if (pct >= 100) return { label: t('occ.completo'), color: 'text-red-700', bg: 'bg-red-100' };
  if (pct >= 50) return { label: t('occ.andamento'), color: 'text-blue-700', bg: 'bg-blue-100' };
  return { label: t('occ.iniciado'), color: 'text-yellow-700', bg: 'bg-yellow-100' };
}

function getApprovalLabel(status: string | undefined, t: (chave: string) => string) {
  if (status === 'approved') return { label: t('aprov.aprovado'), cls: 'bg-green-100 text-green-800' };
  if (status === 'rejected') return { label: t('aprov.rejeitado'), cls: 'bg-red-100 text-red-800' };
  return { label: t('aprov.pendente'), cls: 'bg-yellow-100 text-yellow-800' };
}


export default function EventStandsPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = useTranslations('AdminStands');
  const erroApi = useErroApi('AdminErrosApi');
  const locale = useLocale();
  const fmt = useFormatadorData();
  const resolvedParams = use(params);
  const slug = resolvedParams.slug;
  const router = useRouter();

  const formRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importPreview, setImportPreview] = useState<ImportPreviewState | null>(null);
  const [importing, setImporting] = useState(false);

  const [event, setEvent] = useState<Event | null>(null);
  const [stands, setStands] = useState<Stand[]>([]);
  const [stats, setStats] = useState<StandStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingStand, setEditingStand] = useState<Stand | null>(null);
  // Toggle "mostrar removidos" do modal (default desligado, reposto a cada abertura)
  const [showRemoved, setShowRemoved] = useState(false);

  // Relatório de ocupação
  const [reportMode, setReportMode] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportStands, setReportStands] = useState<Stand[]>([]);
  const [filter, setFilter] = useState<OccupancyFilter>('all');
  const [expandedStandId, setExpandedStandId] = useState<string | null>(null);

  // Filtros da tabela principal (client-side, só visual — não afeta export/stats/import)
  const [searchQuery, setSearchQuery] = useState('');
  const [pavilhaoFilter, setPavilhaoFilter] = useState('');            // '' = todos
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'full' | 'no-reg'>('all');

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    description: '',
    maxRegistrations: 3,
    responsibleName: '',
    responsibleEmail: '',
    responsiblePhone: '',
    location: '',
    isActive: true
  });

  useEffect(() => {
    loadStands();
  }, [slug]);

  const loadStands = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/admin/eventos/${slug}/stands`);
      if (response.ok) {
        const data = await response.json();
        if (data.event) setEvent(data.event);
        setStats(data);
        setStands(data.stands || []);
      } else {
        const errorData = await response.json().catch(() => ({}));
        if (errorData.error === 'Event not found') {
          alert(t('eventoNaoEncontrado'));
          router.push('/admin/dashboard');
        } else {
          alert(t('erroCarregar'));
        }
      }
    } catch (error) {
      console.error('Error loading stands:', error);
      alert(t('erroCarregar'));
    } finally {
      setLoading(false);
    }
  };

  // Pavilhão/setor = prefixo do location antes do " - " (texto livre com convenção forte).
  const standPavilhao = (loc?: string) => (loc || '').trim().split(/\s*[-–]\s*/)[0].trim();

  // Dropdown de pavilhões: valores distintos derivados da lista, com contagem, ordenados (pt-BR).
  const pavilhoes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of stands) {
      const pav = standPavilhao(s.location);
      if (pav) counts.set(pav, (counts.get(pav) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  }, [stands]);

  // Filtros combináveis (AND). Status usa os MESMOS campos dos cards do topo (stands.ts:192-195):
  //  active = isActive · full = isFull (currentCount>=max) · no-reg = currentCount===0.
  const filteredStands = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stands.filter((s) => {
      const matchSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.location || '').toLowerCase().includes(q);
      const matchPavilhao = !pavilhaoFilter || standPavilhao(s.location) === pavilhaoFilter;
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && s.isActive) ||
        (statusFilter === 'full' && s.isFull) ||
        (statusFilter === 'no-reg' && (s.currentCount ?? 0) === 0);
      return matchSearch && matchPavilhao && matchStatus;
    });
  }, [stands, searchQuery, pavilhaoFilter, statusFilter]);

  const filtersActive = searchQuery.trim() !== '' || pavilhaoFilter !== '' || statusFilter !== 'all';
  const clearFilters = () => {
    setSearchQuery('');
    setPavilhaoFilter('');
    setStatusFilter('all');
  };

  const loadOccupancyReport = async () => {
    try {
      setReportLoading(true);
      const response = await fetch(`/api/admin/eventos/${slug}/stands?withParticipants=true`);
      if (response.ok) {
        const data = await response.json();
        setReportStands(data.stands || []);
      } else {
        alert(t('erroRelatorio'));
      }
    } catch (error) {
      console.error('Error loading report:', error);
      alert(t('erroRelatorio'));
    } finally {
      setReportLoading(false);
    }
  };

  const handleToggleReport = () => {
    if (!reportMode) {
      setReportMode(true);
      setFilter('all');
      setExpandedStandId(null);
      loadOccupancyReport();
    } else {
      setReportMode(false);
    }
  };

  const filteredReportStands = reportStands.filter(s => {
    const count = s.currentCount ?? 0;
    const pct = s.usagePercentage ?? 0;
    if (filter === 'empty') return count === 0;
    if (filter === 'full') return pct >= 100;
    if (filter === 'partial') return count > 0 && pct < 100;
    return true;
  });

  const getUsageColor = (percentage?: number) => {
    if (!percentage) return 'bg-gray-200';
    if (percentage >= 100) return 'bg-red-500';
    if (percentage >= 80) return 'bg-yellow-500';
    if (percentage >= 50) return 'bg-blue-500';
    return 'bg-green-500';
  };

  const exportOccupancyReport = () => {
    if (reportStands.length === 0) {
      alert(t('nadaExportar'));
      return;
    }

    const wb = XLSX.utils.book_new();

    // Aba 1: Resumo de stands
    const summaryData = reportStands.map(stand => {
      const occ = getOccupancyStatus(stand, t);
      return {
        [t('plan.col.stand')]: stand.name,
        [t('plan.col.codigo')]: stand.code,
        [t('plan.col.localizacao')]: stand.location || '',
        [t('plan.col.responsavel')]: stand.responsibleName || '',
        [t('plan.col.respEmail')]: stand.responsibleEmail || '',
        [t('plan.col.respTelefone')]: stand.responsiblePhone || '',
        [t('plan.col.limite')]: stand.maxRegistrations,
        [t('plan.col.cadastrados')]: stand.currentCount ?? 0,
        [t('plan.col.vagas')]: stand.availableSlots ?? 0,
        [t('plan.col.ocupacao')]: Math.round(stand.usagePercentage ?? 0),
        [t('plan.col.status')]: occ.label,
        [t('plan.col.standAtivo')]: stand.isActive ? t('sim') : t('nao'),
      };
    });

    const wsSummary = XLSX.utils.json_to_sheet(summaryData);
    wsSummary['!cols'] = [
      { wch: 25 }, { wch: 15 }, { wch: 20 }, { wch: 25 }, { wch: 30 },
      { wch: 20 }, { wch: 10 }, { wch: 12 }, { wch: 18 }, { wch: 14 }, { wch: 18 }, { wch: 12 }
    ];
    XLSX.utils.book_append_sheet(wb, wsSummary, t('plan.abaOcupacao'));

    // Aba 2: Participantes por stand
    const participantRows: any[] = [];
    reportStands.forEach(stand => {
      const participants = stand.participants || [];
      if (participants.length === 0) {
        participantRows.push({
          [t('plan.col.stand')]: stand.name,
          [t('plan.col.codigoStand')]: stand.code,
          [t('plan.col.respStand')]: stand.responsibleName || '',
          [t('plan.col.participante')]: t('plan.semCadastro'),
          [t('plan.col.cpf')]: '',
          [t('plan.col.email')]: '',
          [t('plan.col.telefone')]: '',
          [t('plan.col.aprovacao')]: '',
          [t('plan.col.dataCadastro')]: '',
        });
      } else {
        participants.forEach(p => {
          const approval = getApprovalLabel(p.approvalStatus, t);
          participantRows.push({
            [t('plan.col.stand')]: stand.name,
            [t('plan.col.codigoStand')]: stand.code,
            [t('plan.col.respStand')]: stand.responsibleName || '',
            [t('plan.col.participante')]: p.name,
            [t('plan.col.cpf')]: p.cpf,
            [t('plan.col.email')]: p.email || '',
            [t('plan.col.telefone')]: p.phone || '',
            [t('plan.col.aprovacao')]: approval.label,
            [t('plan.col.dataCadastro')]: fmt.data(p.createdAt),
          });
        });
      }
    });

    const wsParticipants = XLSX.utils.json_to_sheet(participantRows);
    wsParticipants['!cols'] = [
      { wch: 25 }, { wch: 15 }, { wch: 25 }, { wch: 30 }, { wch: 15 },
      { wch: 30 }, { wch: 18 }, { wch: 14 }, { wch: 15 }
    ];
    XLSX.utils.book_append_sheet(wb, wsParticipants, t('plan.abaParticipantes'));

    // Aba 3: Stands sem cadastro (para cobrança)
    const emptySummary = reportStands
      .filter(s => (s.currentCount ?? 0) === 0)
      .map(s => ({
        [t('plan.col.stand')]: s.name,
        [t('plan.col.codigo')]: s.code,
        [t('plan.col.localizacao')]: s.location || '',
        [t('plan.col.responsavel')]: s.responsibleName || '',
        [t('plan.col.respEmail')]: s.responsibleEmail || '',
        [t('plan.col.respTelefone')]: s.responsiblePhone || '',
        [t('plan.col.limiteVagas')]: s.maxRegistrations,
        [t('plan.col.observacao')]: t('plan.nenhum'),
      }));

    if (emptySummary.length > 0) {
      const wsEmpty = XLSX.utils.json_to_sheet(emptySummary);
      wsEmpty['!cols'] = [
        { wch: 25 }, { wch: 15 }, { wch: 20 }, { wch: 25 }, { wch: 30 }, { wch: 20 }, { wch: 15 }, { wch: 30 }
      ];
      XLSX.utils.book_append_sheet(wb, wsEmpty, t('plan.abaVazios'));
    }

    const date = new Date().toISOString().split('T')[0];
    XLSX.writeFile(wb, t('plan.arquivoRelatorio', { evento: String(event?.slug || 'evento'), data: String(date) }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingStand
      ? `/api/admin/eventos/${slug}/stands?id=${editingStand.id}`
      : `/api/admin/eventos/${slug}/stands`;
    const method = editingStand ? 'PUT' : 'POST';
    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      if (response.ok) {
        alert(editingStand ? t('atualizado') : t('criado'));
        setShowForm(false);
        setEditingStand(null);
        resetForm();
        loadStands();
      } else {
        const error = await response.json();
        alert(erroApi(error, error.error || t('erroSalvar')));
      }
    } catch (error) {
      console.error('Error saving stand:', error);
      alert(t('erroSalvar'));
    }
  };

  const handleEdit = async (stand: Stand) => {
    try {
      // Abre sempre no default (só cadastrados); o toggle é opt-in por abertura
      setShowRemoved(false);
      const response = await fetch(`/api/admin/eventos/${slug}/stands?id=${stand.id}`);
      if (response.ok) {
        const detailedStand = await response.json();
        setEditingStand(detailedStand);
        setFormData({
          name: detailedStand.name,
          code: detailedStand.code,
          description: detailedStand.description || '',
          maxRegistrations: detailedStand.maxRegistrations,
          responsibleName: detailedStand.responsibleName || '',
          responsibleEmail: detailedStand.responsibleEmail || '',
          responsiblePhone: detailedStand.responsiblePhone || '',
          location: detailedStand.location || '',
          isActive: detailedStand.isActive
        });
        setShowForm(true);
        setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
      } else {
        alert(t('erroDetalhes'));
      }
    } catch (error) {
      console.error('Error loading stand details:', error);
      alert(t('erroDetalhes'));
    }
  };

  // Liga/desliga os removidos na lista do modal. Recarrega só o stand aberto —
  // não toca em formData, para não perder o que o admin já digitou.
  const toggleRemovidos = async (mostrar: boolean) => {
    if (!editingStand) return;
    setShowRemoved(mostrar);
    try {
      const qs = mostrar ? '&includeRemoved=1' : '';
      const response = await fetch(`/api/admin/eventos/${slug}/stands?id=${editingStand.id}${qs}`);
      if (response.ok) {
        const detailedStand = await response.json();
        setEditingStand(detailedStand);
      } else {
        setShowRemoved(!mostrar);
        alert(t('erroLista'));
      }
    } catch (error) {
      console.error('Error reloading stand participants:', error);
      setShowRemoved(!mostrar);
      alert(t('erroLista'));
    }
  };

  const handleDelete = async (standId: string) => {
    if (!confirm(t('confirmaDeletar'))) return;
    try {
      const response = await fetch(`/api/admin/eventos/${slug}/stands?id=${standId}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        alert(t('deletado'));
        loadStands();
      } else {
        const error = await response.json();
        alert(erroApi(error, error.message || error.error || t('erroDeletar')));
      }
    } catch (error) {
      console.error('Error deleting stand:', error);
      alert(t('erroDeletar'));
    }
  };

  // APAGAR CADASTRO PERMANENTEMENTE — hard delete, e é MUITO mais destrutivo do
  // que o "Retirar da equipe" do painel do gestor, que é soft-remove.
  //
  // O que some junto, por cascade no banco (verificado no schema em 04/09/2026):
  //   ApprovalLog            — quem aprovou e quando
  //   AccessLog              — TODAS as entradas e saídas da pessoa no evento
  //   ParticipantTerminalSync, ParticipantEditToken, HikCentralSyncLog
  // O que sobrevive: o AuditLog (entityId/targetParticipantId são texto, sem FK),
  // então o registro de que houve exclusão e de quem a fez permanece.
  //
  // Até 04/09 a confirmação falava só em "cadastro, foto e documentos" e omitia
  // aprovações e entradas/saídas — justamente o histórico que ninguém quer
  // apagar sem saber. O texto abaixo diz tudo.
  const handleDeleteParticipant = async (participant: Participant) => {
    const aviso = [
      t('apagar.1', { nome: String(participant.name) }),
      '',
      t('apagar.2'),
      t('apagar.3'),
      t('apagar.4'),
      t('apagar.5'),
      '',
      t('apagar.6'),
      '',
      t('apagar.7'),
      t('apagar.8')
    ].join('\n')
    if (!confirm(aviso)) return;
    try {
      const response = await fetch(`/api/admin/participants/${participant.id}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        // Remove da lista do modal aberto e recarrega os stands (contagem/estado)
        setEditingStand(prev => prev && prev.participants
          ? { ...prev, participants: prev.participants.filter(p => p.id !== participant.id) }
          : prev);
        loadStands();
      } else {
        const error = await response.json();
        alert(erroApi(error, error.message || error.error || t('erroExcluir')));
      }
    } catch (error) {
      console.error('Error deleting participant:', error);
      alert(t('erroExcluir'));
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      code: '',
      description: '',
      maxRegistrations: 3,
      responsibleName: '',
      responsibleEmail: '',
      responsiblePhone: '',
      location: '',
      isActive: true
    });
  };

  const downloadTemplate = () => {
    const c = colunasDoModelo(locale);
    const templateData = [
      {
        [c.codigo]: 'STAND001',
        [c.nome]: t('plan.exNome1'),
        [c.limite]: 5,
        [c.descricao]: t('plan.exDescricao'),
        [c.localizacao]: t('plan.exLocal1'),
        [c.responsavel]: t('plan.exResp'),
        [c.email]: t('plan.exEmail'),
        [c.telefone]: t('plan.exTelefone'),
        [c.ativo]: 'S'
      },
      {
        [c.codigo]: 'STAND002',
        [c.nome]: t('plan.exNome2'),
        [c.limite]: 3,
        [c.descricao]: '',
        [c.localizacao]: t('plan.exLocal2'),
        [c.responsavel]: '',
        [c.email]: '',
        [c.telefone]: '',
        [c.ativo]: 'S'
      }
    ];
    const ws = XLSX.utils.json_to_sheet(templateData);
    ws['!cols'] = [
      { wch: 15 }, { wch: 25 }, { wch: 20 }, { wch: 30 }, { wch: 25 },
      { wch: 25 }, { wch: 30 }, { wch: 20 }, { wch: 12 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Stands');
    const instructions = [
      { [t('plan.instrucoes')]: '' },
      { [t('plan.instrucoes')]: t('plan.i1') },
      { [t('plan.instrucoes')]: t('plan.i2') },
      { [t('plan.instrucoes')]: t('plan.i3') },
      { [t('plan.instrucoes')]: t('plan.i4') },
      { [t('plan.instrucoes')]: t('plan.i5') },
      { [t('plan.instrucoes')]: t('plan.i6') },
      { [t('plan.instrucoes')]: '' },
      { [t('plan.instrucoes')]: t('plan.evento', { evento: String(event?.name) }) },
    ];
    const wsInstructions = XLSX.utils.json_to_sheet(instructions);
    wsInstructions['!cols'] = [{ wch: 60 }];
    XLSX.utils.book_append_sheet(wb, wsInstructions, t('plan.abaInstrucoes'));
    XLSX.writeFile(wb, t('plan.arquivoModelo', { evento: String(event?.slug || 'evento') }));
  };

  // Parse + validação (as MESMAS regras de sempre), montando o preview por linha.
  // NÃO grava — só constrói a tabela para conferência.
  const buildImportRows = (jsonData: any[]): ImportPreviewRow[] => {
    const existingCodes = new Set(stands.map(s => s.code?.toUpperCase().trim()));
    return jsonData.map((row: any, index: number) => {
      const rowNum = index + 2; // +1 cabeçalho, +1 base-1
      const code = lerColuna(row, 'codigo')?.toString().toUpperCase().trim() || '';
      const name = lerColuna(row, 'nome')?.toString().trim() || '';
      const maxRegistrations = parseInt(lerColuna(row, 'limite'));
      let error: string | undefined;
      if (!code) error = t('val.codigo');
      else if (!name) error = t('val.nome');
      else if (!maxRegistrations || maxRegistrations < 1) error = t('val.limite');
      const valid = !error;
      return {
        rowNum, code, name,
        maxRegistrations: Number.isNaN(maxRegistrations) ? null : maxRegistrations,
        isActive: lerColuna(row, 'ativo')?.toString().toUpperCase() !== 'N',
        responsibleName: lerColuna(row, 'responsavel')?.toString().trim() || '',
        responsibleEmail: lerColuna(row, 'email')?.toString().trim() || '',
        responsiblePhone: lerColuna(row, 'telefone')?.toString().trim() || '',
        description: lerColuna(row, 'descricao')?.toString().trim() || '',
        location: lerColuna(row, 'localizacao')?.toString().trim() || '',
        valid, error,
        action: valid ? (existingCodes.has(code) ? 'update' : 'create') : null,
      };
    });
  };

  // Selecionar arquivo → PREVIEW (sem escrita). A gravação só em confirmImport.
  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet);
      if (jsonData.length === 0) {
        alert(t('arquivoVazio'));
        return;
      }
      setImportPreview({ fileName: file.name, rows: buildImportRows(jsonData) });
    } catch (error) {
      console.error('Error importing:', error);
      alert(t('erroArquivo'));
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Confirmação explícita → grava (endpoint inalterado). Só as linhas válidas.
  const confirmImport = async () => {
    if (!importPreview) return;
    const standsToImport = importPreview.rows.filter(r => r.valid).map(r => ({
      code: r.code, name: r.name, maxRegistrations: r.maxRegistrations,
      description: r.description, location: r.location,
      responsibleName: r.responsibleName, responsibleEmail: r.responsibleEmail,
      responsiblePhone: r.responsiblePhone, isActive: r.isActive,
    }));
    if (standsToImport.length === 0) { alert(t('nenhumValido')); return; }
    setImporting(true);
    try {
      const response = await fetch(`/api/admin/eventos/${slug}/stands/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stands: standsToImport })
      });
      if (response.ok) {
        const result = await response.json();
        setImportPreview(null);
        alert(t('importOk', { criados: String(result.created), atualizados: String(result.updated) }));
        loadStands();
      } else {
        const error = await response.json();
        alert(t('erroImportacao', { erro: erroApi(error, String(error.error)) }));
      }
    } catch (error) {
      console.error('Error importing:', error);
      alert(t('erroProcessar'));
    } finally {
      setImporting(false);
    }
  };

  const exportStands = () => {
    if (stands.length === 0) { alert(t('nenhumExportar')); return; }
    const exportData = stands.map(stand => ({
      [t('plan.col.codigo')]: stand.code,
      [t('plan.col.nome')]: stand.name,
      [t('plan.col.limiteRegistros')]: stand.maxRegistrations,
      [t('plan.col.registrosAtuais')]: stand.currentCount || 0,
      [t('plan.col.vagas')]: stand.availableSlots || 0,
      [t('plan.col.uso')]: Math.round(stand.usagePercentage || 0),
      [t('plan.col.descricao')]: stand.description || '',
      [t('plan.col.localizacao')]: stand.location || '',
      [t('plan.col.nomeResp')]: stand.responsibleName || '',
      [t('plan.col.emailResp')]: stand.responsibleEmail || '',
      [t('plan.col.telefoneResp')]: stand.responsiblePhone || '',
      [t('plan.col.ativo')]: stand.isActive ? t('sim') : t('nao'),
      [t('plan.col.criadoEm')]: fmt.data(stand.createdAt)
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    ws['!cols'] = [
      { wch: 15 }, { wch: 25 }, { wch: 18 }, { wch: 18 }, { wch: 18 },
      { wch: 10 }, { wch: 30 }, { wch: 25 }, { wch: 25 }, { wch: 30 },
      { wch: 20 }, { wch: 10 }, { wch: 15 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Stands');
    XLSX.writeFile(wb, `stands_${event?.slug || 'evento'}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  if (!event) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-500">{t('carregandoEvento')}</p>
      </div>
    );
  }

  const filterCounts = {
    all: reportStands.length,
    empty: reportStands.filter(s => (s.currentCount ?? 0) === 0).length,
    partial: reportStands.filter(s => (s.currentCount ?? 0) > 0 && (s.usagePercentage ?? 0) < 100).length,
    full: reportStands.filter(s => (s.usagePercentage ?? 0) >= 100).length,
  };

  return (
    // text-gray-900: o <body> do site é texto branco; sem cor própria aqui, título e
    // célula sem classe de cor somem no fundo claro.
    <div className="min-h-screen bg-gray-50 p-4 text-gray-900">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <div className="flex justify-between items-center mb-4">
            <div>
              <div className="flex items-center gap-2 text-sm text-gray-500 mb-2">
                <Link href="/admin/dashboard" className="hover:text-blue-600">{t('dashboard')}</Link>
                <span>/</span>
                <Link href={`/admin/eventos/${slug}`} className="hover:text-blue-600">{event.name}</Link>
                <span>/</span>
                <span className="text-gray-900">{t('stands')}</span>
              </div>
              <h1 className="text-3xl font-bold text-gray-900">{t('tituloEvento')} {event.name}</h1>
              <p className="text-gray-600 mt-1">
                {reportMode ? t('relatorioTexto') : t('configureTexto')}
              </p>
            </div>
            <Link href={`/admin/eventos/${slug}`} className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300">
              {t('voltar')}
            </Link>
          </div>

          {/* Statistics */}
          {stats && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-6">
              <div className="bg-blue-50 p-4 rounded-lg">
                <p className="text-sm text-blue-600 font-medium">{t('cards.total')}</p>
                <p className="text-3xl font-bold text-blue-900">{stats.total}</p>
              </div>
              <div className="bg-green-50 p-4 rounded-lg">
                <p className="text-sm text-green-600 font-medium">{t('cards.ativos')}</p>
                <p className="text-3xl font-bold text-green-900">{stats.active}</p>
              </div>
              <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                <p className="text-sm text-gray-600 font-medium">{t('cards.semCadastro')}</p>
                <p className="text-3xl font-bold text-gray-700">{stats.withoutRegistrations ?? 0}</p>
              </div>
              <div className="bg-red-50 p-4 rounded-lg">
                <p className="text-sm text-red-600 font-medium">{t('cards.cheios')}</p>
                <p className="text-3xl font-bold text-red-900">{stats.full}</p>
              </div>
              <div className="bg-purple-50 p-4 rounded-lg">
                <p className="text-sm text-purple-600 font-medium">{t('cards.cadastros')}</p>
                <p className="text-3xl font-bold text-purple-900">
                  {stands.reduce((sum, s) => sum + (s.currentCount || 0), 0)}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="mb-6 flex flex-wrap gap-3">
          {!reportMode && (
            <>
              <button
                onClick={() => { resetForm(); setEditingStand(null); setShowForm(!showForm); }}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
              >
                {showForm ? t('cancelar') : t('novoMais')}
              </button>
              <button onClick={downloadTemplate} className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium">
                {t('baixarTemplate')}
              </button>
              <label className="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium cursor-pointer">
                {t('importarExcel')}
                <input ref={fileInputRef} type="file" accept=".xlsx,.xls" onChange={handleImport} className="hidden" />
              </label>

              {importPreview && (() => {
                const validRows = importPreview.rows.filter(r => r.valid);
                const invalid = importPreview.rows.length - validRows.length;
                const creates = validRows.filter(r => r.action === 'create').length;
                const updates = validRows.filter(r => r.action === 'update').length;
                return (
                  <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-lg shadow-xl w-full max-w-5xl max-h-[88vh] flex flex-col">
                      <div className="px-6 py-4 border-b">
                        <h2 className="text-lg font-bold text-gray-900">{t('previa.titulo')}</h2>
                        <p className="text-sm text-gray-600 mt-1">
                          {t('previa.arquivo')} <strong>{importPreview.fileName}</strong> {t('previa.nada')}
                        </p>
                        <div className="flex flex-wrap gap-3 mt-2 text-sm">
                          <span className="text-green-700">{t('previa.validas')} <strong>{validRows.length}</strong></span>
                          <span className="text-blue-700">{t('previa.novos')} <strong>{creates}</strong></span>
                          <span className="text-amber-700">{t('previa.sobrescritas')} <strong>{updates}</strong></span>
                          {invalid > 0 && <span className="text-red-700">{t('previa.comErro')} <strong>{invalid}</strong></span>}
                        </div>
                      </div>
                      <div className="overflow-auto p-4 flex-1">
                        <table className="w-full text-sm border-collapse">
                          <thead>
                            <tr className="text-left text-gray-600 border-b">
                              <th className="py-2 px-2">{t('previa.linha')}</th>
                              <th className="py-2 px-2">{t('previa.acao')}</th>
                              <th className="py-2 px-2">{t('col.codigo')}</th>
                              <th className="py-2 px-2">{t('col.nome')}</th>
                              <th className="py-2 px-2">{t('col.limite')}</th>
                              <th className="py-2 px-2">{t('ativo')}</th>
                              <th className="py-2 px-2">{t('form.respEmail')}</th>
                              <th className="py-2 px-2">{t('col.status')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {importPreview.rows.map((r) => (
                              <tr key={r.rowNum} className={`border-b ${r.valid ? '' : 'bg-red-50'}`}>
                                <td className="py-2 px-2 text-gray-500">{r.rowNum}</td>
                                <td className="py-2 px-2">
                                  {r.action === 'create' && <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-xs font-medium">{t('previa.create')}</span>}
                                  {r.action === 'update' && <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-medium">{t('previa.update')}</span>}
                                  {!r.action && <span className="text-gray-500">—</span>}
                                </td>
                                <td className="py-2 px-2 font-mono">{r.code || <span className="text-red-500 italic">{t('previa.vazio')}</span>}</td>
                                <td className="py-2 px-2">{r.name || <span className="text-red-500 italic">{t('previa.vazio')}</span>}</td>
                                <td className="py-2 px-2">{r.maxRegistrations ?? <span className="text-red-500 italic">—</span>}</td>
                                <td className="py-2 px-2">{r.isActive ? t('sim') : t('nao')}</td>
                                <td className="py-2 px-2">
                                  {r.responsibleEmail
                                    ? <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-medium border border-teal-200">{r.responsibleEmail}</span>
                                    : <span className="text-gray-500 italic">{t('previa.semEmail')}</span>}
                                </td>
                                <td className="py-2 px-2">
                                  {r.valid
                                    ? <span className="text-green-600">{t('previa.valida')}</span>
                                    : <span className="text-red-600">✗ {r.error}</span>}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="px-6 py-4 border-t flex items-center justify-between gap-3 bg-gray-50">
                        <p className="text-xs text-gray-500 max-w-md">
                          {t('previa.aviso')}
                        </p>
                        <div className="flex gap-2 shrink-0">
                          <button onClick={() => setImportPreview(null)} disabled={importing}
                            className="px-5 py-2 rounded-lg bg-gray-200 text-gray-700 hover:bg-gray-300 disabled:opacity-50">
                            {t('cancelar')}
                          </button>
                          <button onClick={confirmImport} disabled={importing || validRows.length === 0}
                            className="px-5 py-2 rounded-lg bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-50">
                            {importing ? t('importandoReticencias') : t('previa.confirmar', { n: String(validRows.length) })}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
              {stands.length > 0 && (
                <button onClick={exportStands} className="px-6 py-3 bg-orange-600 text-white rounded-lg hover:bg-orange-700 font-medium">
                  {t('exportarStands')}
                </button>
              )}
            </>
          )}

          {stands.length > 0 && (
            <button
              onClick={handleToggleReport}
              className={`px-6 py-3 rounded-lg font-medium ${
                reportMode
                  ? 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                  : 'bg-indigo-600 text-white hover:bg-indigo-700'
              }`}
            >
              {reportMode ? t('voltarGerenciar') : t('rel.botao')}
            </button>
          )}

          {reportMode && reportStands.length > 0 && (
            <button
              onClick={exportOccupancyReport}
              className="px-6 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-medium"
            >
              {t('rel.exportar')}
            </button>
          )}
        </div>

        {/* ===== RELATÓRIO DE OCUPAÇÃO ===== */}
        {reportMode && (
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="p-6">
              <h2 className="text-xl font-bold mb-1">{t('rel.titulo')}</h2>
              <p className="text-sm text-gray-500 mb-4">
                {t('rel.texto')}
              </p>

              {reportLoading ? (
                <div className="text-center py-12">
                  <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-indigo-500 border-t-transparent mb-3"></div>
                  <p className="text-gray-500">{t('rel.carregando')}</p>
                </div>
              ) : (
                <>
                  {/* Filter tabs */}
                  <div className="flex flex-wrap gap-2 mb-4">
                    {([
                      { key: 'all', label: t('rel.todos'), color: 'bg-gray-100 text-gray-700 hover:bg-gray-200' },
                      { key: 'empty', label: t('occ.semCadastro'), color: 'bg-gray-100 text-gray-700 hover:bg-gray-200' },
                      { key: 'partial', label: t('rel.incompletos'), color: 'bg-blue-50 text-blue-700 hover:bg-blue-100' },
                      { key: 'full', label: t('rel.completos'), color: 'bg-red-50 text-red-700 hover:bg-red-100' },
                    ] as { key: OccupancyFilter; label: string; color: string }[]).map(f => (
                      <button
                        key={f.key}
                        onClick={() => setFilter(f.key)}
                        className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                          filter === f.key
                            ? 'ring-2 ring-indigo-500 ring-offset-1 ' + f.color
                            : f.color
                        }`}
                      >
                        {f.label}
                        <span className="ml-2 bg-white bg-opacity-70 px-1.5 py-0.5 rounded-full text-xs font-bold">
                          {filterCounts[f.key]}
                        </span>
                      </button>
                    ))}
                  </div>

                  {filteredReportStands.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">{t('rel.nenhum')}</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-sm font-medium text-gray-700 w-6"></th>
                            <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.stand')}</th>
                            <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.ocupacao')}</th>
                            <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.status')}</th>
                            <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.responsavel')}</th>
                            <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.contato')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {filteredReportStands.map(stand => {
                            const occ = getOccupancyStatus(stand, t);
                            const isExpanded = expandedStandId === stand.id;
                            const participants = stand.participants || [];
                            return (
                              <>
                                <tr
                                  key={stand.id}
                                  className={`cursor-pointer transition-colors ${isExpanded ? 'bg-indigo-50' : 'hover:bg-gray-50'}`}
                                  onClick={() => setExpandedStandId(isExpanded ? null : stand.id)}
                                >
                                  <td className="px-4 py-3 text-gray-500 text-sm">
                                    {isExpanded ? '▼' : '▶'}
                                  </td>
                                  <td className="px-4 py-3">
                                    <p className="font-medium text-gray-900">{stand.name}</p>
                                    <p className="text-xs text-gray-500 font-mono">{stand.code}</p>
                                    {stand.location && <p className="text-xs text-gray-500">{stand.location}</p>}
                                  </td>
                                  <td className="px-4 py-3">
                                    <div className="flex items-center gap-2">
                                      <span className={`font-semibold ${(stand.usagePercentage ?? 0) >= 100 ? 'text-red-600' : 'text-gray-800'}`}>
                                        {stand.currentCount ?? 0} / {stand.maxRegistrations}
                                      </span>
                                    </div>
                                    <div className="w-28 mt-1">
                                      <div className="bg-gray-200 rounded-full h-2">
                                        <div
                                          className={`h-2 rounded-full ${getUsageColor(stand.usagePercentage)}`}
                                          style={{ width: `${Math.min(stand.usagePercentage ?? 0, 100)}%` }}
                                        />
                                      </div>
                                      <p className="text-xs text-gray-500 mt-0.5">{Math.round(stand.usagePercentage ?? 0)}%</p>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${occ.bg} ${occ.color}`}>
                                      {occ.label}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-sm text-gray-700">
                                    {stand.responsibleName || <span className="text-gray-500 italic">{t('rel.naoInformado')}</span>}
                                  </td>
                                  <td className="px-4 py-3 text-sm">
                                    {stand.responsibleEmail && (
                                      <a href={`mailto:${stand.responsibleEmail}`} className="text-blue-600 hover:underline block text-xs">
                                        {stand.responsibleEmail}
                                      </a>
                                    )}
                                    {stand.responsiblePhone && (
                                      <a href={`tel:${stand.responsiblePhone}`} className="text-gray-600 hover:underline block text-xs">
                                        {stand.responsiblePhone}
                                      </a>
                                    )}
                                    {!stand.responsibleEmail && !stand.responsiblePhone && (
                                      <span className="text-gray-500 text-xs italic">-</span>
                                    )}
                                  </td>
                                </tr>

                                {/* Linha expandida com participantes */}
                                {isExpanded && (
                                  <tr key={`${stand.id}-expanded`} className="bg-indigo-50">
                                    <td colSpan={6} className="px-8 pb-4 pt-0">
                                      {participants.length === 0 ? (
                                        <div className="py-4 text-center text-gray-500 bg-white rounded-lg border border-dashed border-gray-300 mt-2">
                                          <p className="font-medium text-gray-600">{t('rel.semParticipantes')}</p>
                                          <p className="text-sm text-gray-500 mt-1">{t('rel.contate')}</p>
                                        </div>
                                      ) : (
                                        <div className="mt-2 bg-white rounded-lg border border-indigo-200 overflow-hidden">
                                          <div className="px-4 py-2 bg-indigo-100 flex items-center justify-between">
                                            <span className="text-sm font-medium text-indigo-800">
                                              {t('rel.cadastrados', { n: participants.length, total: String(participants.length) })}
                                            </span>
                                          </div>
                                          <table className="w-full">
                                            <thead className="bg-gray-50">
                                              <tr>
                                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">{t('col.nome')}</th>
                                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">{t('col.cpf')}</th>
                                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">{t('col.email')}</th>
                                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">{t('col.telefone')}</th>
                                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">{t('col.aprovacao')}</th>
                                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">{t('col.cadastro')}</th>
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100">
                                              {participants.map(p => {
                                                const appr = getApprovalLabel(p.approvalStatus, t);
                                                return (
                                                  <tr key={p.id} className="hover:bg-gray-50">
                                                    <td className="px-4 py-2 text-sm text-gray-900 font-medium">{p.name}</td>
                                                    <td className="px-4 py-2 text-sm text-gray-600 font-mono">{p.cpf}</td>
                                                    <td className="px-4 py-2 text-sm text-gray-600">{p.email || '-'}</td>
                                                    <td className="px-4 py-2 text-sm text-gray-600">{p.phone || '-'}</td>
                                                    <td className="px-4 py-2">
                                                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${appr.cls}`}>
                                                        {appr.label}
                                                      </span>
                                                    </td>
                                                    <td className="px-4 py-2 text-xs text-gray-500">
                                                      {fmt.data(p.createdAt)}
                                                    </td>
                                                  </tr>
                                                );
                                              })}
                                            </tbody>
                                          </table>
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                )}
                              </>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* ===== GERENCIAMENTO NORMAL ===== */}
        {!reportMode && (
          <>
            {/* Form */}
            {showForm && (
              <div ref={formRef} className="bg-white rounded-lg shadow p-6 mb-6">
                <h2 className="text-xl font-bold mb-4">{editingStand ? t('editarStand') : t('novo')}</h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('form.nome')}</label>
                      <input type="text" required value={formData.name}
                        onChange={(e) => setFormData({...formData, name: e.target.value})}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 bg-white text-gray-900"
                        placeholder={t('form.nomeExemplo')} />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('form.codigo')}</label>
                      <input type="text" required value={formData.code}
                        onChange={(e) => setFormData({...formData, code: e.target.value.toUpperCase()})}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 bg-white text-gray-900"
                        placeholder={t('form.codigoExemplo')} disabled={!!editingStand} />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('form.limite')}</label>
                      <input type="number" required min="1" value={formData.maxRegistrations}
                        onChange={(e) => setFormData({...formData, maxRegistrations: parseInt(e.target.value)})}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 bg-white text-gray-900" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('form.localizacao')}</label>
                      <input type="text" value={formData.location}
                        onChange={(e) => setFormData({...formData, location: e.target.value})}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 bg-white text-gray-900"
                        placeholder={t('form.localExemplo')} />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('form.descricao')}</label>
                      <textarea value={formData.description}
                        onChange={(e) => setFormData({...formData, description: e.target.value})}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 bg-white text-gray-900" rows={2} />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('form.respNome')}</label>
                      <input type="text" value={formData.responsibleName}
                        onChange={(e) => setFormData({...formData, responsibleName: e.target.value})}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 bg-white text-gray-900" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('form.respEmail')}</label>
                      <input type="email" value={formData.responsibleEmail}
                        onChange={(e) => setFormData({...formData, responsibleEmail: e.target.value})}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 bg-white text-gray-900" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('form.respTelefone')}</label>
                      <input type="tel" value={formData.responsiblePhone}
                        onChange={(e) => setFormData({...formData, responsiblePhone: e.target.value})}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 bg-white text-gray-900" />
                    </div>
                    <div className="flex items-center">
                      <input type="checkbox" id="isActive" checked={formData.isActive}
                        onChange={(e) => setFormData({...formData, isActive: e.target.checked})}
                        className="h-4 w-4 text-blue-600" />
                      <label htmlFor="isActive" className="ml-2 text-sm text-gray-700">{t('form.ativo')}</label>
                    </div>
                  </div>

                  {editingStand && (() => {
                    const lista = editingStand.participants || [];
                    const cadastrados = lista.filter(p => p.status !== 'removed');
                    const removidos = lista.filter(p => p.status === 'removed');
                    return (
                    <div className="mt-6 border-t pt-6">
                      <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
                        <h3 className="text-lg font-bold">{t('vinculados')}{cadastrados.length})</h3>
                        {/* O filtro sozinho esconde a CAUSA de um CPF bloqueado para
                            recadastro; o toggle devolve essa informação ao admin. */}
                        <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showRemoved}
                            onChange={(e) => toggleRemovidos(e.target.checked)}
                            className="h-4 w-4 text-blue-600"
                          />
                          {t('mostrarRemovidos')}
                        </label>
                      </div>

                      {lista.length === 0 ? (
                        <p className="text-sm text-gray-500">
                          {showRemoved
                            ? t('semParticipantes')
                            : t('semParticipantesDica')}
                        </p>
                      ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.nome')}</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.cpf')}</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.email')}</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.status')}</th>
                              <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">{t('col.acoes')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200">
                            {lista.map(participant => {
                              const appr = getApprovalLabel(participant.approvalStatus, t);
                              const removido = participant.status === 'removed';
                              return (
                                <tr key={participant.id} className={removido ? 'bg-gray-50/70 text-gray-500' : 'hover:bg-gray-50'}>
                                  <td className="px-4 py-3 text-sm text-gray-900">{participant.name}</td>
                                  <td className="px-4 py-3 text-sm text-gray-600">{participant.cpf}</td>
                                  <td className="px-4 py-3 text-sm text-gray-600">{participant.email || '-'}</td>
                                  <td className="px-4 py-3">
                                    {removido ? (
                                      <span
                                        className="px-2 py-1 rounded-full text-xs font-medium bg-gray-200 text-gray-700"
                                        title={textoRemocao(participant.removal, { t, fmt })}
                                      >
                                        {textoRemocao(participant.removal, { t, fmt })}
                                      </span>
                                    ) : (
                                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${appr.cls}`}>{appr.label}</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteParticipant(participant)}
                                      className="text-red-600 hover:text-red-800 text-sm font-medium"
                                      title={removido
                                        ? t('apagarRemovidoDica')
                                        : t('apagarDica')}
                                    >
                                      {t('apagarCadastro')}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      )}

                      <p className="text-xs text-gray-500 mt-2">
                        {t('excluirStandAviso')}
                        {removidos.length > 0 && t('excluirStandRemovidos')}
                      </p>
                    </div>
                    );
                  })()}

                  <div className="flex gap-3 pt-4">
                    <button type="submit" className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">
                      {editingStand ? t('atualizar') : t('criar')} {t('stand')}
                    </button>
                    <button type="button"
                      onClick={() => { setShowForm(false); setEditingStand(null); resetForm(); }}
                      className="px-6 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 font-medium">
                      {t('cancelar')}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Stands List */}
            <div className="bg-white rounded-lg shadow overflow-hidden">
              <div className="p-6">
                <h2 className="text-xl font-bold mb-4">{t('lista')}</h2>

                {/* Filtros da tabela — client-side, combináveis (AND). Só visual: não afetam
                    export/stats/import, que seguem na lista completa `stands`. */}
                {stands.length > 0 && (
                  <div className="flex flex-wrap items-center gap-3 mb-4">
                    <div className="relative flex-1 min-w-[220px]">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none">🔍</span>
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={t('buscar')}
                        className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <select
                      value={pavilhaoFilter}
                      onChange={(e) => setPavilhaoFilter(e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    >
                      <option value="">{t('localTodos')}</option>
                      {pavilhoes.map(([pav, count]) => (
                        <option key={pav} value={pav}>{pav} ({count})</option>
                      ))}
                    </select>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                      className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    >
                      <option value="all">{t('statusTodos')}</option>
                      <option value="active">{t('ativo')}</option>
                      <option value="full">{t('cheio')}</option>
                      <option value="no-reg">{t('occ.semCadastro')}</option>
                    </select>
                    {filtersActive && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="px-3 py-2 text-sm text-gray-600 hover:text-gray-900 underline"
                      >
                        {t('limparFiltros')}
                      </button>
                    )}
                    <span className="text-sm text-gray-500 ml-auto whitespace-nowrap">
                      {t('mostrando')} <strong>{filteredStands.length}</strong> {t('de')} {stands.length}
                    </span>
                  </div>
                )}

                {loading && stands.length === 0 ? (
                  <div className="text-center py-8"><p className="text-gray-500">{t('carregando')}</p></div>
                ) : stands.length === 0 ? (
                  <div className="text-center py-8">
                    <p className="text-gray-500">{t('nenhumNoEvento')}</p>
                    <p className="text-sm text-gray-500 mt-2">{t('nenhumDica')}</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.nome')}</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.codigo')}</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.uso')}</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.progresso')}</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.ocupacao')}</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.status')}</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.responsavel')}</th>
                          <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t('col.link')}</th>
                          <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">{t('col.acoes')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {filteredStands.map(stand => {
                          const occ = getOccupancyStatus(stand, t);
                          return (
                            <tr key={stand.id} className="hover:bg-gray-50">
                              <td className="px-4 py-3">
                                <div>
                                  <p className="font-medium text-gray-900">{stand.name}</p>
                                  {stand.location && <p className="text-xs text-gray-500">{stand.location}</p>}
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <code className="bg-gray-100 px-2 py-1 rounded text-sm">{stand.code}</code>
                              </td>
                              <td className="px-4 py-3">
                                <span className={`font-medium ${stand.isFull ? 'text-red-600' : 'text-gray-900'}`}>
                                  {stand.currentCount || 0} / {stand.maxRegistrations}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="w-32">
                                  <div className="bg-gray-200 rounded-full h-2">
                                    <div className={`h-2 rounded-full ${getUsageColor(stand.usagePercentage)}`}
                                      style={{ width: `${Math.min(stand.usagePercentage || 0, 100)}%` }} />
                                  </div>
                                  <p className="text-xs text-gray-500 mt-1">{Math.round(stand.usagePercentage || 0)}%</p>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${occ.bg} ${occ.color}`}>
                                  {occ.label}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${stand.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                                  {stand.isActive ? t('ativo') : t('inativo')}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                {stand.responsibleName ? (
                                  <div className="text-sm">
                                    <p className="text-gray-900">{stand.responsibleName}</p>
                                    {stand.responsibleEmail && <p className="text-xs text-gray-500">{stand.responsibleEmail}</p>}
                                  </div>
                                ) : (
                                  <span className="text-gray-500 text-sm">-</span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <StandLinksCell
                                  stand={stand}
                                  onChanged={loadStands}
                                  eventName={event?.name}
                                  idiomaMensagens={event?.idiomaMensagens}
                                  registrationDeadline={event ? registrationDeadlineLabel(event) : null}
                                />
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button onClick={() => handleEdit(stand)} className="text-blue-600 hover:text-blue-800 text-sm font-medium mr-3">
                                  {t('editar')}
                                </button>
                                <button onClick={() => handleDelete(stand.id)} className="text-red-600 hover:text-red-800 text-sm font-medium">
                                  {t('deletar')}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {filteredStands.length === 0 && (
                      <div className="text-center py-10 text-gray-500 text-sm">
                        {t('nenhumFiltro')}{' '}
                        <button type="button" onClick={clearFilters} className="text-blue-600 hover:text-blue-800 underline">
                          {t('limparFiltros')}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
