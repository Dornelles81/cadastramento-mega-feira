'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useErroApi } from '../../lib/i18n/erro-api-client'

/**
 * Botão de reativar, no painel do gestor.
 *
 * Confirma antes, porque reativar OCUPA uma vaga do stand — e a mensagem diz o
 * que reativar não faz: não traz a foto de volta. A remoção apagou a biometria
 * (LGPD), então a pessoa volta à equipe sem acesso ao terminal até tirar foto
 * nova. Esconder isso faria o gestor achar que resolveu, e a falha só
 * apareceria na catraca, no dia.
 */
export default function ReativarCredenciadoButton({
  token,
  participantId,
  participantName
}: {
  token: string
  participantId: string
  participantName: string
}) {
  const erroApi = useErroApi()
  const t = useTranslations('StandAcoes')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const reativar = async () => {
    const ok = window.confirm(t('reativar.confirmar', { nome: participantName }))
    if (!ok) return

    setEnviando(true)
    setErro(null)
    try {
      const r = await fetch('/api/stand-reactivation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, participantId })
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) {
        setErro(erroApi(j, j.message || j.error || t('reativar.erro')))
        return
      }
      // Recarrega: a lista é renderizada no servidor.
      window.location.reload()
    } catch (e: any) {
      setErro(e?.message ?? t('falhaConexao'))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={reativar}
        disabled={enviando}
        className="px-3 py-1.5 text-sm rounded-lg border border-emerald-300 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap"
      >
        {enviando ? t('reativar.enviando') : t('reativar.botao')}
      </button>
      {erro && <p className="text-xs text-red-600 max-w-[16rem] text-right">{erro}</p>}
    </div>
  )
}
