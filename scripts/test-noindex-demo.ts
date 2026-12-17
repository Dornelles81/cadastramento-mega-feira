/**
 * A demo fica fora do buscador e a produção não muda (next.config.js). Sem banco.
 *   node_modules\.bin\tsx.cmd scripts\test-noindex-demo.ts
 */
const config = require('../next.config.js')

let falhas = 0
const ok = (cond: boolean, nome: string) => { if (!cond) falhas++; console.log(`${cond ? 'OK  ' : 'FALHA'} ${nome}`) }

async function cabecalhos(VERCEL_ENV?: string, ref?: string) {
  for (const [k, v] of [['VERCEL_ENV', VERCEL_ENV], ['VERCEL_GIT_COMMIT_REF', ref]] as const) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v
  }
  return (await config.headers()) as { source: string; headers: { key: string; value: string }[] }[]
}
const geral = (h: Awaited<ReturnType<typeof cabecalhos>>) =>
  h.some((r) => r.source === '/:path*' && r.headers.some((x) => x.key === 'X-Robots-Tag' && x.value === 'noindex, nofollow'))

;(async () => {
  const local = JSON.stringify(await cabecalhos())
  ok(!geral(await cabecalhos()), 'local: sem noindex geral')
  ok(JSON.stringify(await cabecalhos('production', 'main')) === local, 'produção: cabeçalhos idênticos aos de sempre')
  ok(JSON.stringify(await cabecalhos('production', 'i18n-espanhol')) === local, 'produção nunca bloqueia, seja qual for o branch')
  ok(JSON.stringify(await cabecalhos('preview', 'outro-branch')) === local, 'preview de outro branch: nada muda')
  const demo = await cabecalhos('preview', 'i18n-espanhol')
  ok(geral(demo), 'demo: noindex em todas as páginas')
  ok(demo[demo.length - 1].source === '/:path*', 'demo: a regra é a última (vence as outras)')
  ok(geral(await cabecalhos('preview', '')), 'preview sem nome de branch (linha de comando): bloqueia')
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTODOS PASSARAM')
  process.exit(falhas ? 1 : 0)
})()
