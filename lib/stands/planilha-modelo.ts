/**
 * Cabeçalhos da planilha-modelo de stands.
 *
 * O modelo sai no idioma ativo, mas a importação aceita os DOIS: quem baixou em
 * espanhol e trocou a tela para português (ou o contrário) não pode receber
 * "Código é obrigatório" em todas as linhas. Por isso os nomes ficam aqui, e não
 * em messages/: são formato de arquivo, lidos de volta em buildImportRows.
 */
const COLUNAS = {
  pt: {
    codigo: 'Código*',
    nome: 'Nome*',
    limite: 'Limite de Registros*',
    descricao: 'Descrição',
    localizacao: 'Localização',
    responsavel: 'Nome do Responsável',
    email: 'Email do Responsável',
    telefone: 'Telefone do Responsável',
    ativo: 'Ativo (S/N)'
  },
  es: {
    codigo: 'Código*',
    nome: 'Nombre*',
    limite: 'Límite de inscripciones*',
    descricao: 'Descripción',
    localizacao: 'Ubicación',
    responsavel: 'Nombre del responsable',
    email: 'Correo del responsable',
    telefone: 'Teléfono del responsable',
    ativo: 'Activo (S/N)'
  }
} as const

export type ColunaModelo = keyof (typeof COLUNAS)['pt']

/** Cabeçalhos do modelo no idioma ativo (qualquer outro valor → português). */
export function colunasDoModelo(locale: string): Record<ColunaModelo, string> {
  return locale === 'es' ? COLUNAS.es : COLUNAS.pt
}

/** Valor da coluna na linha importada, com o cabeçalho em português ou em espanhol. */
export function lerColuna(linha: Record<string, any>, coluna: ColunaModelo): any {
  return linha[COLUNAS.pt[coluna]] ?? linha[COLUNAS.es[coluna]]
}
