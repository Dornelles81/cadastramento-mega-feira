/**
 * Localização do evento por país. Sem banco, sem rede.
 *
 *   npx tsx scripts/test-divisoes-pais.ts
 *
 * O Brasil é comparado com a lista que estava escrita na tela (commit fixo).
 */
import { execSync } from 'child_process'
import { PAISES_DO_EVENTO, divisaoValida, divisoesDe } from '../lib/event/divisoes-pais'
import { PAISES_PADRAO } from '../lib/participants/pais-evento'
import { buildConsentVars } from '../lib/consent'
import { mensagemSucessoPadrao } from '../lib/event/mensagem-sucesso'
import pt from '../messages/pt.json'
import es from '../messages/es.json'

const ANTES = '5913ab7'
let falhas = 0
const ok = (cond: boolean, nome: string, extra: unknown = '') => {
  if (!cond) falhas++
  console.log(`${cond ? 'OK  ' : 'FALHOU'} ${nome}${!cond && extra !== '' ? '  → ' + JSON.stringify(extra) : ''}`)
}

const tela = execSync(`git show "${ANTES}:app/admin/super/eventos/novo/page.tsx"`, { encoding: 'utf8' })
const antes = [...tela.matchAll(/<option value="([A-Z]{2})">([^<]+)<\/option>/g)].map(([, valor, nome]) => ({ valor, nome }))
ok(antes.length === 27, 'a tela antiga tinha 27 estados', antes.length)
for (const vazio of ['', null, undefined, 'XX']) {
  const d = divisoesDe(vazio)
  ok(d.rotulo === 'Estado' && JSON.stringify(d.lista) === JSON.stringify(antes), `país ${JSON.stringify(vazio)}: mesmos estados, siglas e ordem`)
}
ok(divisaoValida('', 'qualquer') && divisaoValida(null, 'RS'), 'Brasil: a API segue sem validar o estado')

for (const [pais, rotulo, total, capital] of [
  ['PY', 'Departamento', 18, 'Asunción'], ['AR', 'Provincia', 24, 'Ciudad Autónoma de Buenos Aires']
] as const) {
  const d = divisoesDe(pais)
  ok(d.rotulo === rotulo && d.lista.length === total && new Set(d.lista.map((x) => x.valor)).size === total,
    `${pais}: ${total} divisões sem repetição, rótulo "${rotulo}"`, d)
  ok(d.lista[0].valor === capital, `${pais}: a capital vem primeiro`)
  const nomes = d.lista.slice(1).map((x) => x.nome)
  ok(JSON.stringify(nomes) === JSON.stringify([...nomes].sort((a, b) => a.localeCompare(b, 'es'))), `${pais}: o resto em ordem alfabética`, nomes)
  ok(divisaoValida(pais, '') && divisaoValida(pais, capital) && !divisaoValida(pais, 'RS') && !divisaoValida(pais, pais), `${pais}: recusa divisão de outro país`)
}
ok(!divisaoValida('AR', 'Itapúa') && divisaoValida('PY', 'Itapúa'), 'Itapúa só vale no Paraguai')

const codigos = Object.keys(PAISES_PADRAO).sort().join()
ok(PAISES_DO_EVENTO[0].codigo === '' && PAISES_DO_EVENTO.slice(1).map((p) => p.codigo).sort().join() === codigos, 'a tela oferece Brasil e os países configurados')
for (const [l, m] of [['pt', pt], ['es', es]] as const) {
  ok(Object.keys(m.Internacional.documento).sort().join() === codigos, `${l}: rótulo do documento de cada país`)
}

const base = { name: 'E', startDate: '2027-04-08', endDate: '2027-04-11', venueName: 'Local' }
const local = (venueCity: string, venueState: string | null) => buildConsentVars({ ...base, venueCity, venueState }).local
ok(local('Esteio', 'RS') === 'Local — Esteio/RS', 'termo no Brasil: Esteio/RS')
ok(local('Encarnación', 'Itapúa') === 'Local — Encarnación/Itapúa', 'termo no Paraguai: Encarnación/Itapúa')
ok(local('Asunción', 'Asunción') === 'Local — Asunción', 'capital não se repete no termo')

const api = execSync(`git show "${ANTES}:pages/api/admin/eventos/create.ts"`, { encoding: 'utf8' })
const mensagemAntes = /successMessage: '([^']+)'/.exec(api)?.[1]
ok(!!mensagemAntes && ['', null, undefined, 'XX'].every((p) => mensagemSucessoPadrao(p) === mensagemAntes), 'mensagem de sucesso no Brasil: a de sempre')
ok(['PY', 'AR'].every((p) => mensagemSucessoPadrao(p).startsWith('¡Inscripción realizada')), 'mensagem de sucesso em PY e AR: em espanhol')
ok(local('Asunción', 'PY') !== local('Asunción', 'Asunción'), 'termo do stand sem "Asunción/PY"')

console.log(falhas === 0 ? '\nTODOS PASSARAM' : `\n${falhas} FALHA(S)`)
process.exit(falhas === 0 ? 0 : 1)
