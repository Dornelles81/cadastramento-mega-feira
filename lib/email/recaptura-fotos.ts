/**
 * E-mail ao gestor do stand com a lista de fotos que precisam ser refeitas.
 *
 * ── Por que este e-mail existe ─────────────────────────────────────────────
 * Quem tem contato com o participante é o GESTOR DO STAND — foi ele quem
 * despachou o link de cadastro. A organização não tem como falar com cada
 * pessoa: no levantamento de 2026-08-31, ZERO dos participantes com foto de
 * risco tinha telefone próprio cadastrado. Já o e-mail do responsável estava
 * preenchido em 10 de 10 stands.
 *
 * Com ~13% de fotos ruins e 8.000 participantes previstos, seriam mais de mil
 * recapturas. Organizar isso por mensagem manual não escala; este e-mail é o
 * que transfere a tarefa para quem consegue executá-la.
 *
 * NÃO leva link de edição: gerar link de edição de terceiros é decisão de
 * permissão em aberto (o gestor passaria a poder ALTERAR foto de outra pessoa,
 * não só ver). Enquanto isso não se decide, o e-mail aponta para o painel do
 * stand, que o gestor já tem, e para a organização.
 *
 * NÃO leva as fotos anexadas nem embutidas: é biometria, e e-mail é canal que
 * atravessa servidores de terceiros e fica na caixa de entrada indefinidamente.
 * A foto é vista no painel, que exige o token.
 */
import { Resend } from 'resend'
import { HTML_LANG, type Locale } from '../../i18n/config'

export interface PessoaParaRecapturar {
  nome: string
  /** Motivo em linguagem de quem vai pedir a foto, não rótulo técnico. */
  motivo: string
  /**
   * A ORIGEM do motivo, para quem precisa agrupar (prévia no painel, banner).
   * O e-mail não usa — para o gestor a ação é a mesma nas quatro. Opcional
   * porque o template é mais antigo que a classificação.
   */
  tipo?: 'sem-foto' | 'recusada-device' | 'nao-validada' | 'medida-baixa'
}

export interface RecapturaEmailParams {
  to: string
  responsibleName: string | null
  standName: string
  standCode: string
  eventName: string
  /** Link do painel do stand. null = não enviar botão (o gestor já tem o dele). */
  painelLink: string | null
  pessoas: PessoaParaRecapturar[]
  /** Idioma do evento (localeDoEvento). Ausente = português. */
  locale?: Locale
}

const TEAL = '#2DD4BF'
const NAVY = '#1E3A5F'

// Os trechos com <strong> entram no HTML; os nomes já chegam escapados.
const TEXTOS = {
  pt: {
    assunto: (evento: string, n: number, stand: string) =>
      `${evento} — ${n} ${n === 1 ? 'foto precisa' : 'fotos precisam'} ser ${n === 1 ? 'refeita' : 'refeitas'} (${stand})`,
    ola: (nome: string | null) => `Olá${nome ? `, ${nome}` : ''}!`,
    textoResumo: (stand: string, codigo: string, n: number) =>
      `No stand ${stand} (${codigo}), ${n === 1 ? 'uma foto' : `${n} fotos`} do credenciamento ` +
      `${n === 1 ? 'precisa' : 'precisam'} ser refeita${n === 1 ? '' : 's'}.`,
    textoPorque: 'O reconhecimento facial na entrada do evento usa essas fotos. Do jeito que estão, ' +
      'a pessoa pode não ser reconhecida e ficar parada na portaria.',
    textoQuem: 'Quem precisa refazer:',
    textoPainel: (link: string) => `Veja as fotos no painel do seu stand: ${link}`,
    semPainel: 'Veja as fotos no painel do seu stand, pelo link que a organização enviou.',
    textoComo: 'Para refazer: peça à pessoa que faça um novo cadastro pelo link do stand, ou ' +
      'fale com a organização do evento.',
    textoDicas: 'Dicas para uma foto que funciona: rosto de frente, sozinho na imagem, ' +
      'bem iluminado, sem óculos escuros nem boné, e perto o suficiente para o ' +
      'rosto ocupar boa parte da foto.',
    htmlResumo: (stand: string, codigo: string, n: number) =>
      `No stand ${stand} (${codigo}), ` +
      `${n === 1 ? '<strong>uma foto</strong> do credenciamento precisa' : `<strong>${n} fotos</strong> do credenciamento precisam`} ` +
      `ser refeita${n === 1 ? '' : 's'}.`,
    htmlPorque: 'O reconhecimento facial na entrada usa essas fotos. Do jeito que estão, a pessoa pode <strong>não ser reconhecida</strong> e ficar parada na portaria.',
    quem: 'Quem precisa refazer',
    botao: 'Ver as fotos no painel',
    como: 'Como refazer',
    htmlComo: 'Peça à pessoa que faça um novo cadastro pelo link do stand, ou fale com a organização do evento.',
    dicas: 'Uma foto que funciona',
    htmlDicas: 'Rosto de frente &middot; sozinho na imagem &middot; bem iluminado &middot; sem óculos escuros nem boné &middot; perto o suficiente para o rosto ocupar boa parte da foto.',
    rodape: 'E-mail enviado pela organização do evento. Em caso de dúvidas, fale com a organização.'
  },
  es: {
    assunto: (evento: string, n: number, stand: string) =>
      `${evento} — hay que volver a tomar ${n === 1 ? '1 foto' : `${n} fotos`} (${stand})`,
    ola: (nome: string | null) => `¡Hola${nome ? `, ${nome}` : ''}!`,
    textoResumo: (stand: string, codigo: string, n: number) =>
      `En el stand ${stand} (${codigo}) hay que volver a tomar ${n === 1 ? 'una foto' : `${n} fotos`} de la acreditación.`,
    textoPorque: 'El reconocimiento facial en la entrada del evento usa esas fotos. Tal como están, ' +
      'es posible que no se reconozca a la persona y que quede detenida en la entrada.',
    textoQuem: 'Quién necesita una foto nueva:',
    textoPainel: (link: string) => `Vea las fotos en el panel de su stand: ${link}`,
    semPainel: 'Vea las fotos en el panel de su stand, con el enlace que le envió la organización.',
    textoComo: 'Para tomar la foto otra vez: pida a la persona que se inscriba de nuevo con el enlace del stand, o ' +
      'hable con la organización del evento.',
    textoDicas: 'Consejos para una foto que funcione: rostro de frente, solo en la imagen, ' +
      'bien iluminado, sin lentes oscuros ni gorra, y lo bastante cerca para que el ' +
      'rostro ocupe buena parte de la foto.',
    htmlResumo: (stand: string, codigo: string, n: number) =>
      `En el stand ${stand} (${codigo}) hay que volver a tomar ${n === 1 ? '<strong>una foto</strong>' : `<strong>${n} fotos</strong>`} de la acreditación.`,
    htmlPorque: 'El reconocimiento facial en la entrada usa esas fotos. Tal como están, es posible que <strong>no se reconozca a la persona</strong> y que quede detenida en la entrada.',
    quem: 'Quién necesita una foto nueva',
    botao: 'Ver las fotos en el panel',
    como: 'Cómo tomar la foto otra vez',
    htmlComo: 'Pida a la persona que se inscriba de nuevo con el enlace del stand, o hable con la organización del evento.',
    dicas: 'Una foto que funciona',
    htmlDicas: 'Rostro de frente &middot; solo en la imagen &middot; bien iluminado &middot; sin lentes oscuros ni gorra &middot; lo bastante cerca para que el rostro ocupe buena parte de la foto.',
    rodape: 'Correo enviado por la organización del evento. Si tiene dudas, hable con la organización.'
  }
} satisfies Record<Locale, unknown>

export async function sendRecapturaEmail(params: RecapturaEmailParams) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    throw new Error('RESEND_API_KEY não configurada')
  }
  if (params.pessoas.length === 0) {
    throw new Error('Nada a enviar: lista de pessoas vazia')
  }

  const resend = new Resend(apiKey)
  const from =
    process.env.RESEND_FROM_EMAIL || 'Mega Credenciamento <onboarding@resend.dev>'

  const { data, error } = await resend.emails.send({
    from,
    to: params.to,
    ...montarEmailDeRecaptura(params)
  })

  if (error) {
    throw new Error(`Falha no envio do e-mail: ${error.message}`)
  }
  return data
}

/** Assunto e corpo, sem enviar nada (é o que o teste confere). */
export function montarEmailDeRecaptura(p: RecapturaEmailParams) {
  return {
    subject: TEXTOS[p.locale ?? 'pt'].assunto(p.eventName, p.pessoas.length, p.standName),
    html: buildHtml(p),
    text: buildText(p)
  }
}

function buildText(p: RecapturaEmailParams): string {
  const t = TEXTOS[p.locale ?? 'pt']
  return [
    t.ola(p.responsibleName),
    '',
    t.textoResumo(p.standName, p.standCode, p.pessoas.length),
    '',
    t.textoPorque,
    '',
    t.textoQuem,
    ...p.pessoas.map((x) => `  - ${x.nome} — ${x.motivo}`),
    '',
    p.painelLink ? t.textoPainel(p.painelLink) : t.semPainel,
    '',
    t.textoComo,
    '',
    t.textoDicas,
    '',
    'Mega Credenciamento'
  ].join('\n')
}

function buildHtml(p: RecapturaEmailParams): string {
  const locale = p.locale ?? 'pt'
  const t = TEXTOS[locale]
  const linhas = p.pessoas
    .map(
      (x) => `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;">
          <span style="color:#0f172a;font-size:15px;font-weight:600;">${escapeHtml(x.nome)}</span><br/>
          <span style="color:#64748b;font-size:13px;">${escapeHtml(x.motivo)}</span>
        </td>
      </tr>`
    )
    .join('')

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
                ${t.htmlResumo(
                  `<strong>${escapeHtml(p.standName)}</strong>`,
                  `<code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;">${escapeHtml(p.standCode)}</code>`,
                  p.pessoas.length
                )}
              </p>
              <div style="background-color:#fffbeb;border-left:4px solid #f59e0b;padding:12px 16px;border-radius:0 8px 8px 0;margin-bottom:24px;">
                <p style="margin:0;color:#78350f;font-size:14px;line-height:1.6;">
                  ${t.htmlPorque}
                </p>
              </div>
              <p style="margin:0 0 8px;color:#0f172a;font-size:15px;font-weight:600;">${t.quem}</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
                ${linhas}
              </table>
              ${
                p.painelLink
                  ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="center" style="padding:0 0 24px;">
                    <a href="${p.painelLink}"
                       style="display:inline-block;background-color:${TEAL};color:${NAVY};text-decoration:none;font-weight:700;font-size:15px;padding:14px 32px;border-radius:8px;">
                      ${t.botao}
                    </a>
                  </td>
                </tr>
              </table>`
                  : `<p style="margin:0 0 24px;color:#333;font-size:14px;line-height:1.6;">
                  ${t.semPainel}
                </p>`
              }
              <p style="margin:0 0 8px;color:#0f172a;font-size:15px;font-weight:600;">${t.como}</p>
              <p style="margin:0 0 16px;color:#333;font-size:14px;line-height:1.6;">
                ${t.htmlComo}
              </p>
              <div style="background-color:#f8fafc;border-left:4px solid ${TEAL};padding:12px 16px;border-radius:0 8px 8px 0;">
                <p style="margin:0 0 6px;color:#0f172a;font-size:13px;font-weight:600;">${t.dicas}</p>
                <p style="margin:0;color:#475569;font-size:13px;line-height:1.7;">
                  ${t.htmlDicas}
                </p>
              </div>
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
