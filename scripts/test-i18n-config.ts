/**
 * Testa i18n/config.ts e lib/i18n/datas.ts. Não toca banco nem rede.
 *   node_modules\.bin\tsx.cmd scripts\test-i18n-config.ts
 */
import { i18nAtivo, localePadrao, resolverLocale } from '../i18n/config'
import { formatarData, formatarDataHora, formatarHora } from '../lib/i18n/datas'
import pt from '../messages/pt.json'
import es from '../messages/es.json'

let falhas = 0
function igual(nome: string, obtido: unknown, esperado: unknown) {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado)
  if (!ok) falhas++
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${nome}${ok ? '' : `  obtido=${JSON.stringify(obtido)} esperado=${JSON.stringify(esperado)}`}`)
}

// ── Interruptor: produção (sem DEFAULT_LOCALE) fica em pt e IGNORA o cookie
igual('sem DEFAULT_LOCALE: i18n desligado', i18nAtivo({}), false)
igual('DEFAULT_LOCALE vazia: desligado', i18nAtivo({ DEFAULT_LOCALE: '  ' }), false)
igual('sem DEFAULT_LOCALE, sem cookie → pt', resolverLocale(undefined, {}), 'pt')
igual('sem DEFAULT_LOCALE, cookie es → pt (cookie ignorado)', resolverLocale('es', {}), 'pt')

// ── Ligado
igual('DEFAULT_LOCALE=es: ligado', i18nAtivo({ DEFAULT_LOCALE: 'es' }), true)
igual('DEFAULT_LOCALE=es, sem cookie → es', resolverLocale(undefined, { DEFAULT_LOCALE: 'es' }), 'es')
igual('DEFAULT_LOCALE=es, cookie pt → pt', resolverLocale('pt', { DEFAULT_LOCALE: 'es' }), 'pt')
igual('DEFAULT_LOCALE=pt, cookie es → es', resolverLocale('es', { DEFAULT_LOCALE: 'pt' }), 'es')
igual('cookie inválido → padrão', resolverLocale('en', { DEFAULT_LOCALE: 'es' }), 'es')
igual('DEFAULT_LOCALE inválida → pt', localePadrao({ DEFAULT_LOCALE: 'fr' }), 'pt')
igual('DEFAULT_LOCALE com maiúscula', localePadrao({ DEFAULT_LOCALE: 'ES' }), 'es')

// ── Datas: em pt a saída é idêntica ao 'pt-BR' fixo de hoje
const d = new Date('2026-10-19T12:30:00Z')
const tz = { timeZone: 'America/Sao_Paulo' } as const
igual('data pt = pt-BR fixo', formatarData(d, 'pt', tz), d.toLocaleDateString('pt-BR', tz))
igual('dataHora pt = pt-BR fixo', formatarDataHora(d, 'pt', tz), d.toLocaleString('pt-BR', tz))
igual('hora pt = pt-BR fixo', formatarHora(d, 'pt', tz), d.toLocaleTimeString('pt-BR', tz))
igual('data es (es-PY)', formatarData(d, 'es', { ...tz, day: 'numeric', month: 'long', year: 'numeric' }), '19 de octubre de 2026')
igual('locale desconhecido → pt-BR', formatarData(d, 'xx', tz), d.toLocaleDateString('pt-BR', tz))
igual('string ISO aceita', formatarData('2026-10-19T12:30:00Z', 'pt', tz), '19/10/2026')
igual('vazio → ""', formatarData(null, 'pt'), '')
igual('inválido → ""', formatarData('não é data', 'pt'), '')

// ── Dicionários com as MESMAS chaves
function chaves(o: any, p = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? chaves(v, p + k + '.') : [p + k])).sort()
}
igual('pt.json e es.json com as mesmas chaves', chaves(es), chaves(pt))

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTODOS PASSARAM')
process.exit(falhas ? 1 : 0)
