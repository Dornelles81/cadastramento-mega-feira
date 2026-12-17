'use client'

import { PAISES_DO_EVENTO, divisoesDe } from '../../lib/event/divisoes-pais'

const CAMPO = 'w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 bg-white text-gray-900'

/**
 * País do evento e, depois dele, a divisão do país (estado, departamento ou
 * província). Usado ao criar e ao editar o evento; são duas células do grid.
 *
 * `inicial` é o ponto de partida do formulário: voltar ao país de origem
 * devolve a divisão de origem, e trocar de país a esvazia.
 */
export default function PaisEDivisao({ pais, divisao, inicial, onChange }: {
  pais: string
  divisao: string
  inicial: { pais: string; divisao: string }
  onChange: (novo: { pais: string; divisao: string }) => void
}) {
  const { rotulo, lista } = divisoesDe(pais)
  const foraDaLista = divisao !== '' && !lista.some((d) => d.valor === divisao)

  return (
    <>
      <div>
        <label htmlFor="defaultCountry" className="block text-sm font-medium text-gray-700 mb-2">
          País padrão do evento
        </label>
        <select
          id="defaultCountry"
          value={pais}
          onChange={(e) => {
            const novo = e.target.value
            onChange({ pais: novo, divisao: novo === inicial.pais ? inicial.divisao : '' })
          }}
          className={CAMPO}
        >
          {PAISES_DO_EVENTO.map((p) => <option key={p.codigo} value={p.codigo}>{p.nome}</option>)}
        </select>
      </div>

      <div>
        <label htmlFor="venueState" className="block text-sm font-medium text-gray-700 mb-2">
          {rotulo}
        </label>
        <select
          id="venueState"
          value={divisao}
          onChange={(e) => onChange({ pais, divisao: e.target.value })}
          className={CAMPO}
        >
          {divisao === '' && <option value="">Selecione</option>}
          {/* Valor gravado que não é da lista: aparece como está, para que salvar
              o evento por outro motivo não o troque sem ninguém decidir. */}
          {foraDaLista && <option value={divisao}>{divisao} (valor atual)</option>}
          {lista.map((d) => <option key={d.valor} value={d.valor}>{d.nome}</option>)}
        </select>
      </div>

      <p className="md:col-span-2 text-sm text-gray-600">
        O país também define o cadastro. Brasil: CPF e telefone com DDD. Paraguai: abre em Cédula de
        Identidad e +595. Argentina: abre em DNI e +54. Nos dois, outros documentos (CPF incluído) e
        telefones do Brasil, do Paraguai e da Argentina também são aceitos.
      </p>
    </>
  )
}
