/**
 * Texto do WhatsApp automático de aprovação. Usado pelos DOIS endpoints que
 * aprovam (participant-approval e approve-participant).
 *
 * Não há tela: o idioma é o do país padrão do evento (localeDoEvento).
 */
import { formatApprovalMessage } from './evolution-client'
import { formatarData } from '../i18n/datas'
import type { Locale } from '../../i18n/config'

const PADRAO: Record<Locale, string> = {
  pt: 'Ola {nome}!\n\nSeu cadastro para o evento *{evento}* foi *APROVADO* com sucesso!\n\nVoce ja pode acessar o evento utilizando o reconhecimento facial.\n\nNos vemos la!\n\n_Equipe Mega Feira_',
  es: '¡Hola, {nome}!\n\nSu inscripción para el evento *{evento}* fue *APROBADA*.\n\nYa puede ingresar al evento con el reconocimiento facial.\n\n¡Nos vemos allí!\n\n_Equipo Mega Feira_'
}

export function mensagemDeAprovacao(
  locale: Locale,
  /** Texto personalizado em Configurações (`_text_whatsapp_approval`). */
  personalizado: string | null | undefined,
  dados: { name: string; cpf?: string; email?: string | null; phone?: string | null; eventName?: string; eventStart?: Date | null }
): string {
  // O texto personalizado é UM só para o sistema inteiro, escrito em português:
  // evento em espanhol usa o padrão em espanhol, senão a regra do idioma furaria.
  const modelo = (locale === 'pt' && personalizado) || PADRAO[locale]
  return formatApprovalMessage(modelo, {
    name: dados.name,
    cpf: dados.cpf,
    email: dados.email || '',
    phone: dados.phone || '',
    eventName: dados.eventName ?? 'Mega Feira',
    eventDate: formatarData(dados.eventStart, locale)
  })
}
