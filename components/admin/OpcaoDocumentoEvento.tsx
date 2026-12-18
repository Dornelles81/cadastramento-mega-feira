'use client'

import { useEffect, useState } from 'react'

/**
 * "Pedir documento no cadastro" no topo das telas Campos e Documentos do
 * evento. Lê e grava pela mesma API do Editar evento (só super admin: para os
 * demais a leitura é recusada e o quadro não aparece).
 */
export const TEXTO_OPCAO_DOCUMENTO = {
  titulo: 'Pedir documento no cadastro',
  nulo: 'Não definida: funciona como antes (mostra o que estiver configurado e não cobra o "Obrigatório" da tela Documentos)',
  sim: 'Sim: o cadastro pede os documentos configurados e cobra o "Obrigatório"',
  nao: 'Não: o cadastro não pede documento nenhum'
}

export function valorDaOpcao(v: boolean | null | undefined): '' | 'sim' | 'nao' {
  return v === true ? 'sim' : v === false ? 'nao' : ''
}

export default function OpcaoDocumentoEvento({ slug }: { slug: string }) {
  const [valor, setValor] = useState<'' | 'sim' | 'nao' | null>(null)
  const [eraNulo, setEraNulo] = useState(false)
  const [estado, setEstado] = useState<'' | 'salvando' | 'salvo' | 'erro'>('')

  useEffect(() => {
    fetch(`/api/admin/eventos/${slug}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.event) return
        const v = d.event.eventConfigs?.requestDocuments
        setEraNulo(v == null)
        setValor(valorDaOpcao(v))
      })
      .catch(() => {})
  }, [slug])

  if (valor === null) return null

  const salvar = async (novo: '' | 'sim' | 'nao') => {
    const anterior = valor
    setValor(novo)
    setEstado('salvando')
    const r = await fetch(`/api/admin/eventos/${slug}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestDocuments: novo === 'sim' ? true : novo === 'nao' ? false : null })
    }).catch(() => null)
    if (r?.ok) setEstado('salvo')
    else { setValor(anterior); setEstado('erro') }
  }

  return (
    <div className="mb-6 p-4 bg-white border-2 border-purple-200 rounded-lg">
      <label htmlFor="requestDocuments" className="block font-semibold text-gray-800 mb-1">
        {TEXTO_OPCAO_DOCUMENTO.titulo}
      </label>
      <p className="text-sm text-gray-600 mb-2">
        Vale para os campos de arquivo da tela Campos e para a tela Documentos do evento.
      </p>
      <select
        id="requestDocuments"
        value={valor}
        onChange={(e) => salvar(e.target.value as '' | 'sim' | 'nao')}
        disabled={estado === 'salvando'}
        className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white text-gray-900"
      >
        {(eraNulo || valor === '') && <option value="">{TEXTO_OPCAO_DOCUMENTO.nulo}</option>}
        <option value="sim">{TEXTO_OPCAO_DOCUMENTO.sim}</option>
        <option value="nao">{TEXTO_OPCAO_DOCUMENTO.nao}</option>
      </select>
      {estado === 'salvo' && <p className="text-sm text-green-700 mt-1">Salvo.</p>}
      {estado === 'erro' && <p className="text-sm text-red-700 mt-1">Não foi possível salvar. Tente de novo.</p>}
    </div>
  )
}
