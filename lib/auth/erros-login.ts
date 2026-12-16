/**
 * Recusas do login. O NextAuth só devolve UM texto à tela (`result.error`), sem
 * lugar para um código ao lado. Por isso o servidor continua lançando a mensagem
 * em português, tirada daqui, e a tela acha o código comparando com esta MESMA
 * tabela: mudar uma frase aqui muda os dois lados juntos.
 */
export const ERROS_LOGIN = {
  loginObrigatorio: 'Email e senha são obrigatórios',
  loginInvalido: 'Credenciais inválidas',
  contaDesativada: 'Conta desativada. Contate o administrador.',
  contaBloqueada: 'Muitas tentativas falhas. Conta bloqueada por 15 minutos.'
} as const

export const mensagemContaBloqueadaPor = (minutos: number): string =>
  `Conta bloqueada temporariamente. Tente novamente em ${minutos} minuto(s).`

/** O código da mensagem, no formato que `useErroApi` lê. `null` = mensagem desconhecida. */
export function codigoDoErroDeLogin(mensagem: string): { codigo: string; parametros?: { minutos: string } } | null {
  const fixo = Object.entries(ERROS_LOGIN).find(([, m]) => m === mensagem)
  if (fixo) return { codigo: fixo[0] }
  const minutos = /\d+/.exec(mensagem)?.[0]
  return minutos && mensagem === mensagemContaBloqueadaPor(Number(minutos))
    ? { codigo: 'contaBloqueadaPor', parametros: { minutos } }
    : null
}
