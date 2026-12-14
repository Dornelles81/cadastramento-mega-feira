#!/usr/bin/env node
/**
 * Roda o projeto contra o BANCO DE DEMONSTRAÇÃO (projeto Neon separado).
 *
 * Uso:
 *   node scripts/demo.js dev        # next dev contra o banco da demo
 *   node scripts/demo.js build      # next build contra o banco da demo
 *   node scripts/demo.js start      # next start (depois do build)
 *   node scripts/demo.js migrate    # prisma migrate deploy no banco da demo
 *   node scripts/demo.js status     # prisma migrate status no banco da demo
 *   node scripts/demo.js check      # só confere o alvo e sai
 *   node scripts/demo.js script scripts/demo/<arquivo>.ts
 *                                   # roda um script tsx contra o banco da demo
 *                                   # (só os de scripts/demo/ — nunca um script
 *                                   # qualquer do repo, que pode ser de produção)
 *
 * Como funciona: lê o .env.demo.local (fora do Git) e injeta TODAS as suas
 * variáveis no ambiente do processo filho. Next (@next/env) e Prisma (dotenv)
 * só usam o valor de um arquivo .env quando a variável NÃO existe no ambiente —
 * então o que vem daqui vence o .env e o .env.local, que apontam para produção.
 *
 * Por que Node e não .ps1: no Windows/PowerShell, atribuir '' a uma variável de
 * ambiente APAGA a variável, e aí o .env.local preencheria RESEND_API_KEY com a
 * chave real. Pelo spawn do Node a variável vazia chega viva ao filho ("X=").
 *
 * Trava (falha FECHADO): DATABASE_URL e DIRECT_URL têm que apontar para o
 * endpoint declarado em DEMO_DB_ENDPOINT, e nunca para produção nem para o
 * branch de testes. Nenhum comando roda antes dessa conferência.
 */
const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')

const RAIZ = path.resolve(__dirname, '..')
const ARQUIVO = path.join(RAIZ, '.env.demo.local')
const PROIBIDOS = [
  'ep-wandering-waterfall', // produção
  'ep-rough-smoke' // branch "testes" (cópia de produção, com dados reais)
]
// Variáveis que precisam existir no arquivo (mesmo vazias) para não herdar o
// valor de produção do .env.local.
const OBRIGATORIAS = [
  'DATABASE_URL', 'DIRECT_URL', 'DEMO_DB_ENDPOINT',
  'MASTER_KEY', 'NEXTAUTH_SECRET', 'SECRET_KEY', 'CRON_SECRET',
  'RESEND_API_KEY', 'EVOLUTION_ENABLED', 'EVOLUTION_API_KEY'
]

function falhar(msg) {
  console.error('\n[demo] ABORTADO: ' + msg + '\n')
  process.exit(1)
}

function lerArquivo() {
  if (!fs.existsSync(ARQUIVO)) falhar('.env.demo.local não encontrado na raiz do projeto.')
  const vars = {}
  for (const bruta of fs.readFileSync(ARQUIVO, 'utf8').split(/\r?\n/)) {
    const linha = bruta.trim()
    if (!linha || linha.startsWith('#')) continue
    const i = linha.indexOf('=')
    if (i < 1) continue
    const nome = linha.slice(0, i).trim()
    let valor = linha.slice(i + 1).trim()
    if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) {
      valor = valor.slice(1, -1)
    }
    vars[nome] = valor
  }
  return vars
}

function hostDe(url) {
  if (!url) return null
  try { return new URL(url).hostname.toLowerCase() } catch { /* segue */ }
  const m = /@([^/:?]+)/.exec(url)
  return m ? m[1].toLowerCase() : null
}

function conferir(vars) {
  for (const n of OBRIGATORIAS) {
    if (!(n in vars)) falhar(`${n} não está no .env.demo.local (pode ficar vazia, mas tem que estar lá).`)
  }
  const endpoint = (vars.DEMO_DB_ENDPOINT || '').toLowerCase()
  if (!endpoint.startsWith('ep-')) falhar('DEMO_DB_ENDPOINT vazio ou inválido (esperado algo como ep-xxxx-xxxx).')
  if (PROIBIDOS.some((p) => endpoint.includes(p))) falhar('DEMO_DB_ENDPOINT aponta para um banco proibido.')

  const hosts = {}
  for (const n of ['DATABASE_URL', 'DIRECT_URL']) {
    const h = hostDe(vars[n])
    if (!h) falhar(`${n} ausente ou ilegível (ainda é o placeholder?).`)
    if (PROIBIDOS.some((p) => h.includes(p))) falhar(`${n} aponta para um banco PROIBIDO (${h}).`)
    if (!h.startsWith(endpoint)) falhar(`${n} (${h}) não é o endpoint da demo (${endpoint}).`)
    hosts[n] = h
  }
  if (!hosts.DATABASE_URL.includes('-pooler')) falhar('DATABASE_URL deveria ser a conexão POOLED (host com -pooler).')
  if (hosts.DIRECT_URL.includes('-pooler')) falhar('DIRECT_URL deveria ser a conexão DIRETA (host sem -pooler).')
  if ((vars.MASTER_KEY || '').length < 32) falhar('MASTER_KEY com menos de 32 caracteres.')
  if (vars.RESEND_API_KEY !== '') falhar('RESEND_API_KEY precisa ficar VAZIA na demo.')
  if (vars.EVOLUTION_ENABLED !== 'false') falhar('EVOLUTION_ENABLED precisa ser false na demo.')
  return hosts
}

const COMANDOS = {
  dev: ['npx', ['next', 'dev']],
  build: ['npx', ['next', 'build']],
  start: ['npx', ['next', 'start']],
  migrate: ['npx', ['prisma', 'migrate', 'deploy']],
  status: ['npx', ['prisma', 'migrate', 'status']],
  check: null,
  script: null // montado abaixo, depois de validar o caminho
}

const acao = process.argv[2]
if (!(acao in COMANDOS)) falhar('use: node scripts/demo.js dev | build | start | migrate | status | check | script <arquivo>')

if (acao === 'script') {
  // Só scripts de scripts/demo/: os demais scripts do repo foram escritos para
  // produção ou para o banco de testes, e alguns carregam o próprio .env.
  const alvo = path.resolve(RAIZ, process.argv[3] || '')
  const pastaDemo = path.join(RAIZ, 'scripts', 'demo') + path.sep
  if (!alvo.startsWith(pastaDemo) || !alvo.endsWith('.ts') || !fs.existsSync(alvo)) {
    falhar('script: informe um .ts existente dentro de scripts/demo/')
  }
  COMANDOS.script = ['npx', ['tsx', path.relative(RAIZ, alvo)]]
}

const vars = lerArquivo()
const hosts = conferir(vars)

console.log('\n=== BANCO DE DEMONSTRAÇÃO ===')
console.log('  DATABASE_URL -> ' + hosts.DATABASE_URL)
console.log('  DIRECT_URL   -> ' + hosts.DIRECT_URL)
console.log('  variáveis    : ' + Object.keys(vars).join(', '))
console.log('')

if (!COMANDOS[acao]) process.exit(0) // check

const [cmd, args] = COMANDOS[acao]
console.log('> ' + cmd + ' ' + args.join(' '))
const filho = spawn(cmd, args, {
  cwd: RAIZ,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, ...vars }
})
filho.on('exit', (code) => process.exit(code ?? 1))
