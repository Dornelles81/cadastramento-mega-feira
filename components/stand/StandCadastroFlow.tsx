'use client'

import { useState } from 'react'
import Link from 'next/link'
import DynamicForm from '../DynamicForm'
import UniversalFaceCapture from '../UniversalFaceCapture'
import MegaFeiraLogo from '../MegaFeiraLogo'

/**
 * Fluxo de cadastro de credenciado via link do stand (SPEC seção 2.3).
 * Consentimento → Dados (sem seleção de stand) → Foto → Sucesso.
 * O stand vem do token, validado no servidor a cada submissão.
 */

interface StandCadastroFlowProps {
  token: string
  stand: {
    name: string
    code: string
    location: string | null
    maxRegistrations: number
    /** Ocupação canônica: ativos + slots travados (Fase 7) */
    activeCount: number
    /** Próxima liberação de slot travado, formatada (Fase 7) */
    nextRelease?: string | null
  }
  event: {
    name: string
    code: string
    logoUrl: string | null
  }
  requireFace: boolean
  /** Versão do termo versionado ativo (null = fluxo de consentimento antigo). */
  consentTermVersion?: string | null
  /** Termo já renderizado (corpo do repo + variáveis do evento). */
  consentTerm?: string | null
  /**
   * Modo balcão (`?balcao=1`): mostra "Cadastrar outra pessoa" na tela final.
   * Fora dele o botão NÃO existe — no aparelho do participante ele convida uma
   * pessoa a cadastrar outras, e aí o consentimento acaba marcado por quem não
   * é o titular. Não é trava de segurança; é remoção do convite.
   */
  modoBalcao?: boolean
  /** Quem ainda precisa aprovar para o acesso valer no dia. */
  aprovacao?: { necessaria: boolean; porGestor: boolean }
  /**
   * Texto de conclusão proprio do evento (EventConfig.standSuccessMessage).
   * NULL/ausente = a tela final fica EXATAMENTE como sempre foi. Quando vem
   * preenchido, substitui apenas o paragrafo de conclusao — o titulo, o icone,
   * o cartao, o aviso de aprovacao e o modo balcao nao mudam.
   */
  standSuccessMessage?: string | null
  /**
   * Evento aceita documento estrangeiro (EventConfig.allowForeignDocument).
   * Sem isto o formulário é o de sempre: CPF obrigatório, com máscara.
   */
  permiteDocumentoEstrangeiro?: boolean
  /** País padrão do evento (null = Brasil). Ver DynamicForm. */
  paisPadrao?: string | null
}

interface RegistrationData {
  name: string
  /** CPF, OU o número do documento quando `documentType` vem junto. */
  cpf: string
  documentType?: string | null
  documentCountry?: string | null
  email?: string
  phone: string
  consent: boolean
  customData?: any
}

export default function StandCadastroFlow({
  token, stand, event, requireFace, consentTermVersion, consentTerm,
  modoBalcao = false,
  aprovacao = { necessaria: true, porGestor: false },
  standSuccessMessage = null,
  permiteDocumentoEstrangeiro = false,
  paisPadrao = null
}: StandCadastroFlowProps) {
  const isFull = stand.activeCount >= stand.maxRegistrations

  const [step, setStep] = useState<'consent' | 'personal' | 'capture' | 'success'>('consent')
  const [consentChecked, setConsentChecked] = useState(false)
  const [showTerms, setShowTerms] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [registeredName, setRegisteredName] = useState('')
  /**
   * A foto sobrevive a erro de FORMULÁRIO.
   *
   * Até aqui qualquer recusa do servidor (CPF duplicado, termo atualizado,
   * telefone) devolvia a pessoa ao formulário com os dados preenchidos e a foto
   * no lixo: errar um dígito custava refazer a selfie inteira. A única recusa
   * que é DA FOTO é o 413 (imagem grande demais) — nessa, e só nessa, a foto
   * antiga não serve e é descartada, senão reenviar a mesma imagem repetiria o
   * mesmo erro para sempre.
   */
  const [fotoCapturada, setFotoCapturada] = useState<{ imageData: string; faceData?: any } | null>(null)
  const [data, setData] = useState<RegistrationData>({
    name: '',
    cpf: '',
    phone: '',
    consent: false
  })

  const handlePersonalSubmit = (formData: any) => {
    // documentType/documentCountry saem do rest de propósito: sem isso eles
    // entrariam em `customData` e o servidor nunca os veria como identidade.
    const {
      name, cpf, documentType, documentCountry,
      email, phone, evento, eventCode, mesa, estande, standCode, ...custom
    } = formData
    const updated: RegistrationData = {
      ...data,
      name,
      cpf,
      documentType: documentType || null,
      documentCountry: documentCountry || null,
      email,
      phone,
      customData: custom
    }
    setData(updated)
    if (!requireFace) {
      submit('', undefined, updated)
      return
    }
    // Voltou ao formulário depois de uma recusa do servidor: a foto já existe e
    // reenviar direto evita a segunda selfie.
    if (fotoCapturada) {
      submit(fotoCapturada.imageData, fotoCapturada.faceData, updated)
      return
    }
    setStep('capture')
  }

  const submit = async (imageData: string, faceData?: any, override?: RegistrationData) => {
    setIsSubmitting(true)
    const reg = override || data
    if (imageData) setFotoCapturada({ imageData, faceData })

    try {
      const response = await fetch('/api/stand-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          name: reg.name || '',
          cpf: reg.cpf || '',
          documentType: reg.documentType || undefined,
          documentCountry: reg.documentCountry || undefined,
          email: reg.email || '',
          phone: reg.phone || '',
          faceImage: imageData || null,
          faceData,
          consent: reg.consent,
          consentTermVersion: consentTermVersion ?? undefined, // eco da versão (checagem de corrida)
          customData: reg.customData || {}
        })
      })

      if (response.ok) {
        setRegisteredName(reg.name)
        setStep('success')
        return
      }

      let message = `Erro no servidor (${response.status})`
      try {
        const err = await response.json()
        message = err.message || err.error || message
      } catch {}
      alert(`Erro no cadastro: ${message}`)

      if (message.includes('lotado')) {
        // Recarrega para refletir a ocupação atual vinda do servidor
        window.location.reload()
        return
      }

      // Única recusa que é da FOTO: a imagem passou do limite de tamanho.
      // Guardá-la levaria a pessoa a reenviar exatamente a mesma imagem.
      if (response.status === 413) {
        setFotoCapturada(null)
        setStep('capture')
        return
      }

      setStep('personal')
    } catch {
      alert('Erro de conexão. Verifique sua internet e tente novamente.')
      setStep('personal')
    } finally {
      setIsSubmitting(false)
    }
  }

  const header = (
    <div className="text-center py-4">
      <div className="mb-3 flex justify-center">
        {event.logoUrl ? (
          <div className="bg-white rounded-2xl shadow-lg px-5 py-3" style={{ maxWidth: '260px' }}>
            <img src={event.logoUrl} alt={event.name} className="max-h-20 w-auto object-contain" />
          </div>
        ) : (
          <MegaFeiraLogo className="text-4xl" showTagline />
        )}
      </div>
      <h1 className="text-xl font-bold text-white mb-1">{event.name}</h1>
      <p className="text-sm text-verde-agua font-semibold">
        Stand {stand.name}
        {stand.location && <span className="text-white/50 font-normal"> — {stand.location}</span>}
      </p>
    </div>
  )

  if (isFull && step !== 'success') {
    return (
      <div className="min-h-screen gradient-hero flex items-center justify-center p-4">
        <div className="bg-white/10 backdrop-blur-sm rounded-xl p-8 max-w-md text-center border border-white/20">
          <div className="text-5xl mb-4">🎫</div>
          <h1 className="text-2xl font-bold text-white mb-2">
            {stand.nextRelease ? 'Sem Vagas no Momento' : 'Stand Lotado'}
          </h1>
          <p className="text-white/70 mb-6">
            {stand.nextRelease ? (
              <>
                O stand <strong className="text-verde-agua">{stand.name}</strong> está sem vagas
                disponíveis no momento. Próxima liberação:{' '}
                <strong className="text-verde-agua">{stand.nextRelease}</strong>.
              </>
            ) : (
              <>
                O stand <strong className="text-verde-agua">{stand.name}</strong> atingiu o limite de{' '}
                {stand.maxRegistrations} credenciados. Fale com o responsável do stand para liberar uma vaga.
              </>
            )}
          </p>
          {/* A dúvida sobre a regra da virada surge principalmente aqui */}
          <Link
            href={`/stand/${token}/ajuda`}
            className="block mt-3 text-sm text-white/60 hover:text-white underline"
          >
            Entenda como funcionam as vagas e as trocas
          </Link>
        </div>
      </div>
    )
  }

  if (step === 'consent') {
    return (
      <div className="min-h-screen gradient-hero">
        <div className="p-4 safe-area pb-28">
          <div className="max-w-md mx-auto">
            {header}

            <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 mb-4 border border-white/20">
              <p className="text-sm text-white/90 leading-relaxed">
                Para emitir sua credencial coletamos <strong>nome, CPF, contato e foto facial</strong>{' '}
                (reconhecimento biométrico no acesso ao evento). Os dados são criptografados, usados
                apenas para o controle de acesso e excluídos automaticamente após o evento, conforme
                a LGPD (Lei 13.709/2018). Você pode solicitar a exclusão a qualquer momento à
                organização.
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur-sm p-4 rounded-xl border border-white/20">
              <label className="flex items-start space-x-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  className="mt-0.5 h-5 w-5 accent-verde-agua flex-shrink-0"
                  onChange={(e) => setConsentChecked(e.target.checked)}
                />
                <span className="text-sm text-white/90 select-none leading-relaxed">
                  Li e aceito o tratamento dos meus dados pessoais e biométricos para credenciamento
                  e controle de acesso ao evento
                </span>
              </label>
              {consentTerm && (
                <div className="mt-2 pl-8 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTerms(true)}
                    className="text-xs text-verde-agua hover:underline"
                  >
                    Ler termo completo
                  </button>
                  {consentTermVersion && (
                    <span className="text-[10px] text-white/50">Termo v{consentTermVersion}</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {showTerms && consentTerm && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-azul-marinho rounded-lg max-w-2xl w-full max-h-[80vh] overflow-hidden border border-white/20">
              <div className="p-6 border-b border-white/20">
                <h2 className="text-lg font-bold text-white">Termo de Consentimento</h2>
                {consentTermVersion && (
                  <p className="text-xs text-white/50 mt-1">Versão {consentTermVersion}</p>
                )}
              </div>
              <div className="p-6 overflow-y-auto max-h-[60vh]">
                <div className="text-sm text-white/90 whitespace-pre-wrap leading-relaxed">{consentTerm}</div>
              </div>
              <div className="p-6 border-t border-white/20 bg-azul-marinho-dark">
                <button
                  onClick={() => setShowTerms(false)}
                  className="w-full py-3 bg-verde-agua text-white rounded-lg font-semibold hover:bg-verde-agua-dark transition-colors"
                >
                  Entendi
                </button>
              </div>
            </div>
          </div>
        )}

        <div
          className="fixed bottom-0 left-0 right-0 px-4 pt-4 bg-gradient-to-t from-azul-marinho via-azul-marinho/98 to-transparent"
          style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        >
          <div className="max-w-md mx-auto">
            <button
              type="button"
              onClick={() => {
                if (!consentChecked) return
                setData((prev) => ({ ...prev, consent: true }))
                setStep('personal')
              }}
              disabled={!consentChecked}
              className={`w-full py-4 rounded-xl font-semibold text-base transition-all duration-200 shadow-lg ${
                consentChecked
                  ? 'bg-verde-agua text-white hover:bg-verde-agua-dark glow-verde-agua active:scale-95'
                  : 'bg-white/10 text-white/40 cursor-not-allowed'
              }`}
            >
              {consentChecked ? 'Aceitar e Continuar →' : 'Marque a caixa acima para continuar'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (step === 'personal') {
    return (
      <div className="min-h-screen gradient-hero">
        <div className="p-4 safe-area pb-6">
          <div className="max-w-md mx-auto">
            {header}

            {/* Sem este aviso a foto guardada seria invisível: a pessoa clicaria
                em "Continuar" esperando a câmera e cairia direto no envio. */}
            {fotoCapturada && !isSubmitting && (
              <div className="bg-verde-agua/15 border border-verde-agua/40 rounded-lg p-4 mb-4 flex items-center justify-between gap-3">
                <p className="text-sm text-white">
                  📸 Sua foto foi mantida — corrija os dados e continue.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFotoCapturada(null)
                    setStep('capture')
                  }}
                  className="text-xs text-verde-agua underline whitespace-nowrap"
                >
                  Tirar outra
                </button>
              </div>
            )}

            {isSubmitting ? (
              <div className="text-center py-10">
                <div className="text-5xl mb-3 animate-pulse">⏳</div>
                <p className="text-white/80">Enviando cadastro...</p>
              </div>
            ) : (
            <DynamicForm
              onSubmit={handlePersonalSubmit}
              onBack={() => setStep('consent')}
              eventCode={event.code}
              fixedStand={{ name: stand.name, code: stand.code, location: stand.location }}
              permiteDocumentoEstrangeiro={permiteDocumentoEstrangeiro}
              paisPadrao={paisPadrao}
              documentoInicial={{ tipo: data.documentType, pais: data.documentCountry }}
              initialData={{
                name: data.name,
                cpf: data.cpf,
                email: data.email,
                phone: data.phone,
                ...data.customData
              }}
            />
            )}
          </div>
        </div>
      </div>
    )
  }

  if (step === 'capture') {
    return (
      <div className="min-h-screen gradient-hero">
        <div className="p-4 safe-area pb-6">
          <div className="max-w-md mx-auto">
            {header}
            <div className="text-center mb-3">
              <h2 className="text-lg font-bold text-white">Foto para Credencial</h2>
              <p className="text-sm text-white/70">Posicione seu rosto e tire a foto</p>
            </div>
            {isSubmitting ? (
              <div className="text-center py-10">
                <div className="text-5xl mb-3 animate-pulse">⏳</div>
                <p className="text-white/80">Enviando cadastro...</p>
              </div>
            ) : (
              <UniversalFaceCapture onCapture={submit} onBack={() => setStep('personal')} />
            )}
          </div>
        </div>
      </div>
    )
  }

  // success
  return (
    <div className="min-h-screen gradient-hero flex items-center justify-center p-4">
      <div className="max-w-md w-full text-center">
        <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-8 border border-verde-agua/30 mb-6">
          <div className="text-6xl mb-3">🎉</div>
          <h1 className="text-2xl font-bold text-verde-agua mb-2">Cadastro Realizado!</h1>
          {/* Texto de conclusao. O ramo customizado so existe quando o evento
              define `standSuccessMessage`; sem ele o markup e as classes sao os
              mesmos de sempre, linha por linha. `whitespace-pre-line` vive so no
              ramo custom, para o texto configurado respeitar as quebras de
              linha sem alterar em nada o padrao. */}
          {standSuccessMessage ? (
            <p className="text-sm text-white/80 whitespace-pre-line">{standSuccessMessage}</p>
          ) : (
            <p className="text-sm text-white/80">
              Olá, <strong className="text-white">{registeredName}</strong>!<br />
              Seu cadastro no stand <strong className="text-verde-agua">{stand.name}</strong> foi
              concluído.
            </p>
          )}
        </div>
        {/* FALTA UM PASSO, e ele não é do participante.
            Sem esta linha a tela diz "concluído" e a pessoa vai embora achando
            que está liberada — a primeira notícia do contrário seria a catraca
            fechada no dia do evento. Quem aprova depende do evento, então o
            texto também depende: prometer "o responsável do stand aprova" onde
            quem aprova é a organização seria trocar um mal-entendido por outro. */}
        {aprovacao.necessaria && (
          <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-5 border border-white/20 mb-6 text-left">
            <p className="text-sm text-white font-semibold mb-1">Falta um passo</p>
            <p className="text-sm text-white/80">
              {aprovacao.porGestor ? (
                <>
                  O <strong className="text-white">responsável do seu stand</strong> ainda precisa
                  aprovar o seu cadastro para o acesso valer no dia do evento.
                </>
              ) : (
                <>
                  A <strong className="text-white">organização</strong> ainda precisa aprovar o seu
                  cadastro para o acesso valer no dia do evento.
                </>
              )}
            </p>
            <p className="text-xs text-white/60 mt-2">
              Você não precisa fazer mais nada agora.
            </p>
          </div>
        )}

        {/* Só no modo balcão: ver o botão no próprio celular convida a pessoa a
            cadastrar colegas dali mesmo — e o consentimento passaria a ser
            marcado por quem não é o titular. */}
        {modoBalcao && (
          <button
            onClick={() => window.location.reload()}
            className="w-full py-4 bg-verde-agua text-white rounded-xl font-semibold text-base hover:bg-verde-agua-dark transition-all duration-200 shadow-lg glow-verde-agua active:scale-95"
          >
            Cadastrar outra pessoa
          </button>
        )}
        {modoBalcao && (
          <p className="text-xs text-white/50 mt-3">Modo balcão — operado pela organização</p>
        )}
      </div>
    </div>
  )
}
