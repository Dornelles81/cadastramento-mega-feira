/**
 * E-mail transacional com o link mágico do stand (Resend).
 *
 * Enquanto o domínio megacredenciamento.com.br não estiver verificado no
 * Resend, usar o remetente sandbox (onboarding@resend.dev) em dev — basta
 * não definir RESEND_FROM_EMAIL.
 */
import { Resend } from 'resend'
import { HTML_LANG, TAG_FORMATACAO, type Locale } from '../../i18n/config'

export interface StandAccessEmailParams {
  to: string
  responsibleName: string | null
  standName: string
  standCode: string
  eventName: string
  link: string
  expiresAt: Date | null
  /** Idioma do evento (localeDoEvento). Ausente = português. */
  locale?: Locale
}

const TEAL = '#2DD4BF'
const NAVY = '#1E3A5F'

// Os trechos com <strong> entram no HTML; os nomes já chegam escapados.
const TEXTOS = {
  pt: {
    assunto: (evento: string, stand: string) => `Credenciamento ${evento} — acesso do stand ${stand}`,
    ola: (nome: string | null) => `Olá${nome ? `, ${nome}` : ''}!`,
    papel: (stand: string, codigo: string, evento: string) => `Você é o responsável pelo stand ${stand} (${codigo}) no evento ${evento}.`,
    textoUso: 'Use o link abaixo para acessar o painel do seu stand, acompanhar a ocupação das vagas e gerenciar os credenciados:',
    textoAviso: 'Atenção: este é o link de gestão, e ele é pessoal. Quem o tem vê os dados da sua equipe e pode retirar credenciados do stand. NÃO o compartilhe com a equipe.',
    textoCadastro: 'Para cadastrar sua equipe, compartilhe só o link de cadastro do stand, fornecido pela organização.',
    validade: (data: string) => `O link é válido até ${data}.`,
    textoDuvidas: 'Em caso de dúvidas, fale com a organização do evento.',
    htmlUso: 'Pelo botão abaixo você acessa o painel do seu stand: acompanha a ocupação das vagas e gerencia os credenciados.',
    botao: 'Acessar painel do stand',
    htmlAviso: '<strong>Atenção: este é o link de gestão, e ele é pessoal.</strong> Quem o tem vê os dados da sua equipe e pode retirar credenciados do stand. <strong>NÃO o compartilhe com a equipe.</strong>',
    htmlCadastro: 'Para cadastrar sua equipe, compartilhe só o <strong>link de cadastro</strong> do stand, fornecido pela organização.',
    semBotao: 'Se o botão não funcionar, copie e cole este endereço no navegador:',
    rodape: 'E-mail enviado pela organização do evento. Em caso de dúvidas, fale com a organização.'
  },
  es: {
    assunto: (evento: string, stand: string) => `Acreditación ${evento} — acceso del stand ${stand}`,
    ola: (nome: string | null) => `¡Hola${nome ? `, ${nome}` : ''}!`,
    papel: (stand: string, codigo: string, evento: string) => `Usted es responsable del stand ${stand} (${codigo}) en el evento ${evento}.`,
    textoUso: 'Use el siguiente enlace para entrar al panel de su stand, seguir la ocupación de los cupos y gestionar a los acreditados:',
    textoAviso: 'Atención: este es el enlace de gestión y es personal. Quien lo tenga ve los datos de su equipo y puede quitar acreditados del stand. NO lo comparta con el equipo.',
    textoCadastro: 'Para inscribir a su equipo, comparta solo el enlace de inscripción del stand, que le entrega la organización.',
    validade: (data: string) => `El enlace es válido hasta el ${data}.`,
    textoDuvidas: 'Si tiene dudas, hable con la organización del evento.',
    htmlUso: 'Con el siguiente botón usted entra al panel de su stand: sigue la ocupación de los cupos y gestiona a los acreditados.',
    botao: 'Entrar al panel del stand',
    htmlAviso: '<strong>Atención: este es el enlace de gestión y es personal.</strong> Quien lo tenga ve los datos de su equipo y puede quitar acreditados del stand. <strong>NO lo comparta con el equipo.</strong>',
    htmlCadastro: 'Para inscribir a su equipo, comparta solo el <strong>enlace de inscripción</strong> del stand, que le entrega la organización.',
    semBotao: 'Si el botón no funciona, copie y pegue esta dirección en el navegador:',
    rodape: 'Correo enviado por la organización del evento. Si tiene dudas, hable con la organización.'
  }
} satisfies Record<Locale, unknown>

export async function sendStandAccessEmail(params: StandAccessEmailParams) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    throw new Error('RESEND_API_KEY não configurada')
  }

  const resend = new Resend(apiKey)
  const from =
    process.env.RESEND_FROM_EMAIL || 'Mega Credenciamento <onboarding@resend.dev>'

  const { data, error } = await resend.emails.send({
    from,
    to: params.to,
    ...montarEmailDeAcesso(params)
  })

  if (error) {
    throw new Error(`Falha no envio do e-mail: ${error.message}`)
  }
  return data
}

/** Assunto e corpo, sem enviar nada (é o que o teste confere). */
export function montarEmailDeAcesso(p: StandAccessEmailParams) {
  return {
    subject: TEXTOS[p.locale ?? 'pt'].assunto(p.eventName, p.standName),
    html: buildHtml(p),
    text: buildText(p)
  }
}

function formatDate(d: Date, locale: Locale) {
  return new Intl.DateTimeFormat(TAG_FORMATACAO[locale], {
    dateStyle: 'long',
    timeZone: 'America/Sao_Paulo'
  }).format(d)
}

function buildText(p: StandAccessEmailParams): string {
  const locale = p.locale ?? 'pt'
  const t = TEXTOS[locale]
  return [
    t.ola(p.responsibleName),
    '',
    t.papel(p.standName, p.standCode, p.eventName),
    '',
    t.textoUso,
    '',
    p.link,
    '',
    t.textoAviso,
    '',
    t.textoCadastro,
    p.expiresAt ? `\n${t.validade(formatDate(p.expiresAt, locale))}` : '',
    '',
    t.textoDuvidas,
    '',
    'Mega Credenciamento'
  ].join('\n')
}

function buildHtml(p: StandAccessEmailParams): string {
  const locale = p.locale ?? 'pt'
  const t = TEXTOS[locale]
  return `<!DOCTYPE html>
<html lang="${HTML_LANG[locale]}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&display=swap" rel="stylesheet" />
</head>
<body style="margin:0;padding:0;background-color:#f4f6f8;font-family:'Poppins',Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f6f8;padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;max-width:560px;width:100%;">
          <tr>
            <td style="background-color:${NAVY};padding:28px 32px;">
              <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:700;">Mega Credenciamento</h1>
              <p style="margin:4px 0 0;color:${TEAL};font-size:14px;font-weight:600;">${escapeHtml(p.eventName)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 16px;color:#333;font-size:15px;">
                ${t.ola(p.responsibleName && `<strong>${escapeHtml(p.responsibleName)}</strong>`)}
              </p>
              <p style="margin:0 0 16px;color:#333;font-size:15px;line-height:1.6;">
                ${t.papel(
                  `<strong>${escapeHtml(p.standName)}</strong>`,
                  `<code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;">${escapeHtml(p.standCode)}</code>`,
                  `<strong>${escapeHtml(p.eventName)}</strong>`
                )}
              </p>
              <p style="margin:0 0 24px;color:#333;font-size:15px;line-height:1.6;">
                ${t.htmlUso}
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="center" style="padding:0 0 24px;">
                    <a href="${p.link}"
                       style="display:inline-block;background-color:${TEAL};color:${NAVY};text-decoration:none;font-weight:700;font-size:15px;padding:14px 32px;border-radius:8px;">
                      ${t.botao}
                    </a>
                  </td>
                </tr>
              </table>
              <div style="background-color:#f8fafc;border-left:4px solid ${TEAL};padding:12px 16px;border-radius:0 8px 8px 0;margin-bottom:24px;">
                <p style="margin:0 0 8px;color:#475569;font-size:13px;line-height:1.6;">
                  ${t.htmlAviso}
                </p>
                <p style="margin:0;color:#475569;font-size:13px;line-height:1.6;">
                  ${t.htmlCadastro}
                </p>
              </div>
              ${p.expiresAt ? `<p style="margin:0 0 8px;color:#64748b;font-size:13px;">${t.validade(`<strong>${formatDate(p.expiresAt, locale)}</strong>`)}</p>` : ''}
              <p style="margin:0;color:#64748b;font-size:13px;">
                ${t.semBotao}<br/>
                <a href="${p.link}" style="color:${NAVY};word-break:break-all;">${p.link}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;padding:20px 32px;border-top:1px solid #e2e8f0;">
              <p style="margin:0;color:#94a3b8;font-size:12px;">
                ${t.rodape}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
