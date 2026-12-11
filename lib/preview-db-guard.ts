/**
 * TRAVA: deploy de PREVIEW da Vercel nunca fala com o banco de produção.
 *
 * Um push de qualquer branch gera um preview. Se as variáveis de Preview da
 * Vercel herdarem a DATABASE_URL de produção (o guia de deploy antigo mandava
 * marcar "Production, Preview, Development" juntas), um preview de teste
 * grava cadastros, aprovações e biometria no banco real.
 *
 * ESCOPO — de propósito, estreito:
 *   - Age SOMENTE quando VERCEL_ENV === 'preview'.
 *   - Em produção (VERCEL_ENV === 'production'), em `development` e no
 *     ambiente local (VERCEL_ENV ausente) é um no-op: nada é lido, nada muda.
 *   Este código vai para a main; a produção não pode depender dele.
 *
 * Dentro do preview falha FECHADO: host ilegível também recusa, porque um
 * parse que falha não pode virar "liberado".
 */

/** Endpoints que um preview nunca pode usar. */
const PROIBIDOS_NO_PREVIEW = [
  'ep-wandering-waterfall', // produção (pooler e direto)
  'ep-rough-smoke' // branch Neon "testes": cópia de produção, com dados reais
]

function hostDe(url: string | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    const m = /@([^/:?]+)/.exec(url)
    return m ? m[1].toLowerCase() : null
  }
}

type Env = Record<string, string | undefined>

/** Lança se for um preview apontando para banco proibido. Fora do preview: não faz nada. */
export function assertPreviewDbSeguro(env: Env = process.env): void {
  if (env.VERCEL_ENV !== 'preview') return

  for (const nome of ['DATABASE_URL', 'DIRECT_URL'] as const) {
    const valor = env[nome]
    // DIRECT_URL é opcional em runtime (só a CLI do Prisma usa); DATABASE_URL não.
    if (!valor && nome === 'DIRECT_URL') continue
    const host = hostDe(valor)
    if (!host) {
      throw new Error(`[preview-db-guard] ${nome} ausente ou ilegível num deploy de preview. Abortado.`)
    }
    if (PROIBIDOS_NO_PREVIEW.some((p) => host.includes(p))) {
      throw new Error(
        `[preview-db-guard] ${nome} aponta para um banco proibido em preview (${host}). ` +
          'Configure DATABASE_URL/DIRECT_URL de Preview para o banco de demonstração.'
      )
    }
  }
}
