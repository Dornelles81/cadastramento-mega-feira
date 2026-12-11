/**
 * Testa lib/preview-db-guard.ts SEM tocar em banco nenhum.
 * Os hosts usam o TLD reservado `.invalid` (RFC 2606): nunca resolvem.
 *
 *   node_modules\.bin\tsx.cmd scripts\test-preview-db-guard.ts
 */
import { assertPreviewDbSeguro } from '../lib/preview-db-guard'

const PROD_POOL = 'postgresql://u:p@ep-wandering-waterfall-acykvygu-pooler.sa-east-1.invalid/db'
const PROD_DIRECT = 'postgresql://u:p@ep-wandering-waterfall-acykvygu.sa-east-1.invalid/db'
const TESTES = 'postgresql://u:p@ep-rough-smoke-ac3xtkff-pooler.sa-east-1.invalid/db'
const DEMO = 'postgresql://u:p@ep-demo-exemplo-pooler.sa-east-1.invalid/db'

let falhas = 0
function caso(nome: string, env: Record<string, string | undefined>, deveLancar: boolean) {
  let lancou = false
  try { assertPreviewDbSeguro(env) } catch { lancou = true }
  const ok = lancou === deveLancar
  if (!ok) falhas++
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${nome} (esperado: ${deveLancar ? 'lança' : 'passa'})`)
}

// Fora do preview: comportamento de hoje, mesmo apontando para produção.
caso('produção + banco de produção', { VERCEL_ENV: 'production', DATABASE_URL: PROD_POOL, DIRECT_URL: PROD_DIRECT }, false)
caso('local (sem VERCEL_ENV) + banco de produção', { DATABASE_URL: PROD_POOL, DIRECT_URL: PROD_DIRECT }, false)
caso('development + banco de produção', { VERCEL_ENV: 'development', DATABASE_URL: PROD_POOL }, false)
caso('produção sem DATABASE_URL (não é papel da trava)', { VERCEL_ENV: 'production' }, false)
caso('"Preview" com maiúscula não é preview', { VERCEL_ENV: 'Preview', DATABASE_URL: PROD_POOL }, false)

// No preview.
caso('preview + produção (pooler)', { VERCEL_ENV: 'preview', DATABASE_URL: PROD_POOL, DIRECT_URL: DEMO }, true)
caso('preview + produção só na DIRECT_URL', { VERCEL_ENV: 'preview', DATABASE_URL: DEMO, DIRECT_URL: PROD_DIRECT }, true)
caso('preview + branch testes', { VERCEL_ENV: 'preview', DATABASE_URL: TESTES }, true)
caso('preview sem DATABASE_URL', { VERCEL_ENV: 'preview' }, true)
caso('preview + URL ilegível', { VERCEL_ENV: 'preview', DATABASE_URL: 'lixo' }, true)
caso('preview + demo', { VERCEL_ENV: 'preview', DATABASE_URL: DEMO, DIRECT_URL: DEMO }, false)
caso('preview + demo sem DIRECT_URL', { VERCEL_ENV: 'preview', DATABASE_URL: DEMO }, false)

// Fora do preview a função não pode nem LER as URLs.
const lidas: string[] = []
const espiao = new Proxy({ VERCEL_ENV: 'production', DATABASE_URL: PROD_POOL } as Record<string, string>, {
  get(alvo, chave: string) { lidas.push(chave); return alvo[chave] }
})
assertPreviewDbSeguro(espiao)
const leuSoVercelEnv = lidas.length === 1 && lidas[0] === 'VERCEL_ENV'
if (!leuSoVercelEnv) falhas++
console.log(`${leuSoVercelEnv ? 'OK  ' : 'FALHA'} em produção só lê VERCEL_ENV (leu: ${lidas.join(', ')})`)

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTODOS PASSARAM')
process.exit(falhas ? 1 : 0)
