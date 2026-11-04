import type { MetadataRoute } from 'next'

/**
 * /robots.txt — substitui o antigo public/robots.txt, que apontava o sitemap
 * para um domínio vercel.app.
 *
 * ⚠️ Disallow impede o RASTREIO, não a indexação: o buscador não abre o que está
 * bloqueado aqui e, portanto, não lê o noindex da página. Por isso /admin, /stand,
 * /editar, /balcao, /eventos e /verificar ficam de fora desta lista: é o rastreio
 * liberado que faz o noindex deles valer.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: '/api/',
    },
    sitemap: 'https://megacredenciamento.com.br/sitemap.xml',
  }
}
