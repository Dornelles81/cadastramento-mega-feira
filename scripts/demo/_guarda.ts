/**
 * Trava comum dos scripts da demo: aborta se o banco não for o da demonstração,
 * mesmo que alguém chame o script por fora do demo.js. Importe ANTES de qualquer
 * módulo que abra o banco.
 */
function hostDe(url?: string): string {
  try { return new URL(String(url)).hostname } catch { return '' }
}

const endpoint = process.env.DEMO_DB_ENDPOINT || ''
for (const nome of ['DATABASE_URL', 'DIRECT_URL']) {
  const host = hostDe(process.env[nome])
  if (!endpoint || !host.startsWith(endpoint) || /wandering-waterfall|rough-smoke/.test(host)) {
    console.error(`ABORTADO: ${nome} não aponta para o banco da demo. Rode pelo scripts/demo.js.`)
    process.exit(1)
  }
}

export {}
