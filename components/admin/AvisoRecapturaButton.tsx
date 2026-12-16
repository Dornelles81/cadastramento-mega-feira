'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useErroApi } from '../../lib/i18n/erro-api-client'

/**
 * QUEM PRECISA DE FOTO NOVA — a lista, por stand.
 *
 * ⚠️ O ENVIO POR E-MAIL NÃO É O CANAL ADOTADO (decisão de 04/09/2026). A
 * organização repassa aos gestores pelo canal próprio dela. O que esta tela
 * serve é a LISTA — daí o botão "Copiar lista" ser a ação primária e o envio
 * ficar atrás de um passo a mais, com aviso. Não é botão esquecido: é caminho
 * construído e deliberadamente não adotado.
 *
 * ── Por que existe (04/09/2026) ───────────────────────────────────────────
 * O endpoint `/api/admin/eventos/[slug]/avisar-recaptura` já funcionava e não
 * tinha chamador nenhum na interface. Endpoint que só responde a curl é
 * endpoint que só uma pessoa usa — e a recaptura deixou de ser conserto
 * pontual: com aprovações entrando toda semana, cada lote produz gente cuja
 * foto o equipamento recusa.
 *
 * ── Por que a prévia vem antes, sempre ────────────────────────────────────
 * Enviar e-mail em nome da organização para dezenas de responsáveis é ação
 * externa e irreversível. O `GET` não envia nada e mostra exatamente quem
 * receberia o quê; o `POST` só acontece depois de o operador ver a lista.
 *
 * ── Por que escolher a CLASSE, e não mandar tudo ──────────────────────────
 * As quatro origens não têm a mesma urgência, e isso foi medido, não suposto:
 * das 47 fotos que o nosso gate marcou como risco e que chegaram ao
 * equipamento, o equipamento aceitou as 47 — e as 4 que ele recusou não
 * estavam marcadas por nós. Já `sem-foto` e `recusada-device` são fato e
 * veredito: quem está nelas comprovadamente não entra.
 *
 * Por isso as duas concretas vêm marcadas e as duas de risco vêm desmarcadas.
 * Não é preferência de layout: mandar as quatro juntas seriam 86 pedidos onde
 * 11 são os que importam, gastando a paciência dos gestores justamente antes da
 * feira. Quem quiser incluir as de risco, marca — a informação está na tela.
 */

type Tipo = 'sem-foto' | 'recusada-device' | 'nao-validada' | 'medida-baixa'

// Rótulo e explicação de cada classe: messages/<idioma>.json, AdminFotos.classes.
const CLASSES: { tipo: Tipo; concreta: boolean }[] = [
  {
    tipo: 'sem-foto',
    concreta: true
  },
  {
    tipo: 'recusada-device',
    concreta: true
  },
  {
    tipo: 'nao-validada',
    concreta: false
  },
  {
    tipo: 'medida-baixa',
    concreta: false
  }
]

interface PessoaPrevia { nome: string; motivo: string; tipo?: Tipo }
interface StandPrevia {
  standId: string
  code: string
  name: string
  email: string | null
  temEmail: boolean
  pessoas: PessoaPrevia[]
}
interface Previa {
  evento: string
  lote: number
  totalStands: number
  totalPessoas: number
  porTipo: Record<string, number>
  semEmail: string[]
  stands: StandPrevia[]
}

export default function AvisoRecapturaButton({ slug }: { slug: string }) {
  const t = useTranslations('AdminFotos')
  const erroApi = useErroApi('AdminErrosApi')
  const [aberto, setAberto] = useState(false)
  const [previa, setPrevia] = useState<Previa | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [mostrarEnvio, setMostrarEnvio] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [resultado, setResultado] = useState<string | null>(null)
  // As concretas marcadas; as de risco não. Ver o cabeçalho.
  const [selecionadas, setSelecionadas] = useState<Set<Tipo>>(
    new Set<Tipo>(['sem-foto', 'recusada-device'])
  )

  const abrir = async () => {
    setAberto(true)
    setErro(null)
    setResultado(null)
    setCarregando(true)
    try {
      const r = await fetch(`/api/admin/eventos/${slug}/avisar-recaptura`)
      const j = await r.json()
      if (!r.ok) throw new Error(erroApi(j, j.error || t('erroPrevia')))
      setPrevia(j)
    } catch (e: any) {
      setErro(e?.message ?? t('erroCarregar'))
    } finally {
      setCarregando(false)
    }
  }

  const alternar = (t: Tipo) => {
    setSelecionadas((s) => {
      const n = new Set(s)
      if (n.has(t)) n.delete(t)
      else n.add(t)
      return n
    })
  }

  // Recorte do que está marcado — é o que a tela mostra E o que o POST envia.
  const standsFiltrados = (previa?.stands ?? [])
    .map((s) => ({ ...s, pessoas: s.pessoas.filter((p) => p.tipo && selecionadas.has(p.tipo)) }))
    .filter((s) => s.pessoas.length > 0)
  const totalPessoas = standsFiltrados.reduce((a, s) => a + s.pessoas.length, 0)
  const comEmail = standsFiltrados.filter((s) => s.temEmail)
  const semEmail = standsFiltrados.filter((s) => !s.temEmail)

  const enviar = async () => {
    if (!confirm(
      t('confirmar', { stands: String(comEmail.length), pessoas: String(totalPessoas) })
    )) return
    setEnviando(true)
    setErro(null)
    try {
      const r = await fetch(`/api/admin/eventos/${slug}/avisar-recaptura`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ todos: true, tipos: [...selecionadas] })
      })
      const j = await r.json()
      if (!r.ok) throw new Error(erroApi(j, j.error || t('erroEnvio')))
      const partes = [t('enviados', { n: String(j.enviados?.length ?? 0) })]
      if (j.falhas?.length) partes.push(t('falhas', { n: String(j.falhas.length) }))
      if (j.semEmail?.length) partes.push(t('semEmail', { n: String(j.semEmail.length) }))
      if (j.restantes) partes.push(t('restantes', { n: String(j.restantes) }))
      setResultado(partes.join(' · '))
      await abrirSilencioso()
    } catch (e: any) {
      setErro(e?.message ?? t('erroEnviar'))
    } finally {
      setEnviando(false)
    }
  }

  // Recarrega a prévia após enviar, sem piscar a tela inteira.
  const abrirSilencioso = async () => {
    try {
      const r = await fetch(`/api/admin/eventos/${slug}/avisar-recaptura`)
      if (r.ok) setPrevia(await r.json())
    } catch { /* a prévia velha continua servindo */ }
  }

  /** Texto plano para repassar por WhatsApp/documento: nome, stand e o que fazer. */
  const textoDaLista = () => {
    const L: string[] = [t('listaTitulo', { evento: String(previa?.evento ?? '') }), '']
    for (const s of standsFiltrados) {
      L.push(`STAND ${s.code}`)
      for (const p of s.pessoas) L.push(`  - ${p.nome} — ${p.motivo}`)
      L.push('')
    }
    L.push(t('lista1'))
    L.push(t('lista2'))
    L.push(t('lista3'))
    L.push(t('lista4'))
    return L.join(String.fromCharCode(10))
  }

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(textoDaLista())
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2500)
    } catch {
      setErro(t('erroCopiar'))
    }
  }

  return (
    <>
      <button
        onClick={abrir}
        className="inline-flex items-center px-3 py-2 text-sm bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors shadow-sm"
        title={t('botaoDica')}
      >
        📸 <span className="hidden sm:inline ml-1">{t('botao')}</span>
      </button>

      {aberto && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50" onClick={() => setAberto(false)}>
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 border-b flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">{t('titulo')}</h2>
                <p className="text-sm text-gray-600 mt-0.5">
                  {t('intro1')} <strong>{t('intro2')}</strong> {t('intro3')}
                </p>
              </div>
              <button onClick={() => setAberto(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none" aria-label={t('fechar')}>×</button>
            </div>

            <div className="overflow-auto p-6 space-y-5 flex-1">
              {carregando && <p className="text-sm text-gray-500">{t('carregando')}</p>}
              {erro && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{erro}</p>}
              {resultado && <p className="text-sm text-green-800 bg-green-50 border border-green-200 rounded-lg p-3">{resultado}</p>}

              {previa && (
                <>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">{t('quemAvisar')}</h3>
                    <div className="space-y-2">
                      {CLASSES.map((c) => {
                        const n = previa.porTipo?.[c.tipo] ?? 0
                        return (
                          <label
                            key={c.tipo}
                            className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer ${
                              selecionadas.has(c.tipo) ? 'border-amber-400 bg-amber-50' : 'border-gray-200 bg-white'
                            } ${n === 0 ? 'opacity-50' : ''}`}
                          >
                            <input
                              type="checkbox"
                              className="mt-1"
                              checked={selecionadas.has(c.tipo)}
                              disabled={n === 0}
                              onChange={() => alternar(c.tipo)}
                            />
                            <span className="flex-1">
                              <span className="font-medium text-gray-900">
                                {t(`classes.${c.tipo}.rotulo`)} — {t('nPessoas', { n, total: String(n) })}
                              </span>
                              {c.concreta && (
                                <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-red-100 text-red-800 font-medium">{t('naoEntra')}</span>
                              )}
                              <span className="block text-xs text-gray-600 mt-0.5">{t(`classes.${c.tipo}.explica`)}</span>
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  </div>

                  <div className="rounded-lg bg-gray-50 border border-gray-200 p-3 text-sm text-gray-700">
                    {t('vaiAvisar')} <strong>{comEmail.length}</strong> {t('responsaveisSobre')}{' '}
                    <strong>{totalPessoas}</strong> {t('pessoas')}
                    {semEmail.length > 0 && (
                      <span className="block text-amber-800 mt-1">
                        ⚠ {semEmail.length} {t('standsSemEmail')}{' '}
                        {semEmail.map((s) => s.code).join(', ')}
                      </span>
                    )}
                    {comEmail.length > previa.lote && (
                      <span className="block text-gray-600 mt-1">
                        {t('lotes1')} {previa.lote} {t('lotes2')}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">
                      {t('previa')}
                    </h3>
                    {standsFiltrados.length === 0 ? (
                      <p className="text-sm text-gray-500">{t('ninguem')}</p>
                    ) : (
                      <ul className="space-y-3">
                        {standsFiltrados.map((s) => (
                          <li key={s.standId} className="rounded-lg border border-gray-200 p-3">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-medium text-gray-900">{s.code}</span>
                              <span className={`text-xs ${s.temEmail ? 'text-gray-500' : 'text-amber-700 font-medium'}`}>
                                {s.email ?? t('naoRecebe')}
                              </span>
                            </div>
                            <ul className="mt-1.5 text-sm text-gray-700 space-y-0.5">
                              {s.pessoas.map((p, i) => (
                                <li key={i}>• {p.nome} — <span className="text-gray-500">{p.motivo}</span></li>
                              ))}
                            </ul>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-3 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-3">
              <button onClick={() => setAberto(false)} className="px-4 py-2 rounded-lg bg-gray-200 text-gray-700 hover:bg-gray-300 text-sm font-medium">
                {t('fechar')}
              </button>
              <div className="flex items-center gap-3">
                {!mostrarEnvio ? (
                  <button
                    onClick={() => setMostrarEnvio(true)}
                    className="text-xs text-gray-500 underline hover:text-gray-700"
                    title={t('emailDica')}
                  >
                    {t('porEmail')}
                  </button>
                ) : (
                  <button
                    onClick={enviar}
                    disabled={enviando || comEmail.length === 0}
                    className="px-4 py-2 rounded-lg border border-amber-500 bg-white text-amber-800 text-sm font-medium hover:bg-amber-50 disabled:opacity-50"
                    title={t('emailConfirma')}
                  >
                    {enviando ? t('enviando') : t('enviarA', { n: String(comEmail.length) })}
                  </button>
                )}
                <button
                  onClick={copiar}
                  disabled={totalPessoas === 0}
                  className="px-5 py-2 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {copiado ? t('copiado') : t('copiar', { n: String(totalPessoas) })}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
