import { paisPadraoDe } from '../participants/pais-evento'

const PT = 'Cadastro realizado com sucesso! Retire sua credencial física na secretaria do parque.'
const ES = '¡Inscripción realizada con éxito! Retire su credencial física en la secretaría del predio.'

/**
 * Mensagem de sucesso com que o evento nasce. Segue o PAÍS do evento, e não o
 * idioma de quem está no painel: o texto fica gravado e é o participante que o
 * lê. Paraguai e Argentina em espanhol; vazio ou desconhecido = Brasil.
 */
export function mensagemSucessoPadrao(pais?: string | null): string {
  return paisPadraoDe(pais) ? ES : PT
}
