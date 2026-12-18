/**
 * "PEDIR DOCUMENTO NO CADASTRO" (EventConfig.requestDocuments).
 *
 * Documento chega ao cadastro por dois caminhos: campo do tipo arquivo (tela
 * "Campos") e a tela "Documentos do evento". A opção vale para os dois:
 *
 *   null  não definida: tudo como sempre foi. Mostra o que estiver configurado
 *         e NÃO cobra o "Obrigatório" da tela Documentos (nunca cobrou).
 *   true  pede o que estiver configurado e cobra o obrigatório, na tela e no
 *         servidor.
 *   false não pede nada, e o servidor descarta qualquer documento recebido.
 *
 * Eventos que já existiam ficam em null: nenhum muda sem alguém decidir.
 */

export type OpcaoDocumento = boolean | null | undefined

/** O que o formulário recebe: em `false` some todo campo de arquivo. */
export function camposDoFormulario<T extends { type: string }>(campos: T[], opcao: OpcaoDocumento): T[] {
  return opcao === false ? campos.filter((c) => c.type !== 'file') : campos
}

/** Documentos da tela "Documentos do evento" que o formulário recebe. */
export function documentosDoFormulario<T>(documentos: T[], opcao: OpcaoDocumento): T[] {
  return opcao === false ? [] : documentos
}

/** A tela e o servidor cobram o "Obrigatório"? Só com a opção ligada. */
export const cobraObrigatorio = (opcao: OpcaoDocumento): boolean => opcao === true

export interface CampoDeArquivo { fieldName: string; label: string; required: boolean; validation?: any }
export interface DocumentoConfigurado { documentType: string; label: string; required: boolean }

type Resultado =
  | { ok: true; customData: Record<string, any> }
  | { ok: false; codigo: 'documentoObrigatorio'; label: string; message: string }

const temImagem = (v: any) => !!(v && typeof v === 'object' && v.imageData)

/**
 * Regra do SERVIDOR, igual na página pública e no link do stand. `customData`
 * é o que o formulário mandou: `documents` (imagens) e, para campo de arquivo
 * sem OCR, o nome do arquivo na chave do campo.
 */
export function aplicarOpcaoDocumento(
  opcao: OpcaoDocumento,
  customData: Record<string, any> | null | undefined,
  campos: CampoDeArquivo[],
  documentos: DocumentoConfigurado[]
): Resultado {
  const dados = { ...(customData || {}) }
  if (opcao === false) {
    delete dados.documents
    for (const c of campos) delete dados[c.fieldName]
    return { ok: true, customData: dados }
  }
  if (opcao !== true) return { ok: true, customData: dados }

  const docs = dados.documents || {}
  const faltando =
    campos.find((c) => c.required && !(c.validation?.enableOCR ? temImagem(docs[c.fieldName]) : !!dados[c.fieldName])) ??
    documentos.find((d) => d.required && !temImagem(docs[d.documentType]))
  if (faltando) {
    return { ok: false, codigo: 'documentoObrigatorio', label: faltando.label, message: `O documento "${faltando.label}" é obrigatório.` }
  }
  return { ok: true, customData: dados }
}

/** Busca o que a regra precisa para um evento. Só campos e documentos ATIVOS. */
export async function configuracaoDeDocumentos(prisma: any, eventId: string) {
  const [campos, documentos] = await Promise.all([
    prisma.customField.findMany({ where: { eventId, active: true, type: 'file' }, select: { fieldName: true, label: true, required: true, validation: true } }),
    prisma.documentConfig.findMany({ where: { eventId, active: true }, select: { documentType: true, label: true, required: true } })
  ])
  return { campos: campos as CampoDeArquivo[], documentos: documentos as DocumentoConfigurado[] }
}
