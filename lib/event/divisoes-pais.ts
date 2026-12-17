/**
 * LOCALIZAÇÃO DO EVENTO: a divisão (Event.venueState) segue o país padrão do
 * evento (EventConfig.defaultCountry; vazio = Brasil). Lista única do sistema.
 *
 * O que vai para o banco:
 *   Brasil             a sigla, como sempre foi ("RS")
 *   Paraguai/Argentina o nome ("Itapúa"), porque é o que aparece no termo de
 *                      consentimento; os códigos ISO de lá ("7", "X") não dizem
 *                      nada a quem lê.
 *
 * País novo: uma entrada aqui e outra em lib/participants/pais-evento.ts.
 */
import { paisPadraoDe, type PaisPadrao } from '../participants/pais-evento'

export interface Divisao { valor: string; nome: string }
interface DivisoesDoPais { pais: string; rotulo: string; lista: Divisao[] }

const porNome = (nomes: string[]): Divisao[] => nomes.map((nome) => ({ valor: nome, nome }))

const BRASIL: DivisoesDoPais = {
  pais: 'Brasil',
  rotulo: 'Estado',
  lista: [
    ['AC', 'Acre'], ['AL', 'Alagoas'], ['AP', 'Amapá'], ['AM', 'Amazonas'], ['BA', 'Bahia'],
    ['CE', 'Ceará'], ['DF', 'Distrito Federal'], ['ES', 'Espírito Santo'], ['GO', 'Goiás'],
    ['MA', 'Maranhão'], ['MT', 'Mato Grosso'], ['MS', 'Mato Grosso do Sul'], ['MG', 'Minas Gerais'],
    ['PA', 'Pará'], ['PB', 'Paraíba'], ['PR', 'Paraná'], ['PE', 'Pernambuco'], ['PI', 'Piauí'],
    ['RJ', 'Rio de Janeiro'], ['RN', 'Rio Grande do Norte'], ['RS', 'Rio Grande do Sul'],
    ['RO', 'Rondônia'], ['RR', 'Roraima'], ['SC', 'Santa Catarina'], ['SP', 'São Paulo'],
    ['SE', 'Sergipe'], ['TO', 'Tocantins']
  ].map(([valor, nome]) => ({ valor, nome }))
}

const EXTERIOR: Record<PaisPadrao, DivisoesDoPais> = {
  PY: {
    pais: 'Paraguai',
    rotulo: 'Departamento',
    lista: [
      { valor: 'Asunción', nome: 'Asunción (Distrito Capital)' },
      ...porNome([
        'Alto Paraguay', 'Alto Paraná', 'Amambay', 'Boquerón', 'Caaguazú', 'Caazapá', 'Canindeyú',
        'Central', 'Concepción', 'Cordillera', 'Guairá', 'Itapúa', 'Misiones', 'Ñeembucú',
        'Paraguarí', 'Presidente Hayes', 'San Pedro'
      ])
    ]
  },
  AR: {
    pais: 'Argentina',
    rotulo: 'Provincia',
    lista: porNome([
      'Ciudad Autónoma de Buenos Aires', 'Buenos Aires', 'Catamarca', 'Chaco', 'Chubut', 'Córdoba',
      'Corrientes', 'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja', 'Mendoza', 'Misiones',
      'Neuquén', 'Río Negro', 'Salta', 'San Juan', 'San Luis', 'Santa Cruz', 'Santa Fe',
      'Santiago del Estero', 'Tierra del Fuego', 'Tucumán'
    ])
  }
}

/** Opções do campo "País padrão do evento". '' = Brasil. */
export const PAISES_DO_EVENTO: { codigo: string; nome: string }[] = [
  { codigo: '', nome: 'Brasil (padrão)' },
  ...Object.entries(EXTERIOR).map(([codigo, d]) => ({ codigo, nome: d.pais }))
]

export function divisoesDe(pais?: string | null): DivisoesDoPais {
  const p = paisPadraoDe(pais)
  return p ? EXTERIOR[p] : BRASIL
}

/**
 * Vale no servidor? Só confere evento de outro país: no Brasil a API nunca
 * validou este campo, e continua aceitando o que já aceitava.
 */
export function divisaoValida(pais: string | null | undefined, divisao?: string | null): boolean {
  if (!divisao || !paisPadraoDe(pais)) return true
  return divisoesDe(pais).lista.some((d) => d.valor === divisao)
}
