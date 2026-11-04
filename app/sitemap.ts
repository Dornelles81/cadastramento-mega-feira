import type { MetadataRoute } from 'next'

/**
 * /sitemap.xml — só páginas institucionais públicas. Hoje a única é a home.
 * /admin, /api e os links de cadastro (/stand, /editar, /balcao, /eventos) não
 * entram: não são páginas para o público achar por busca.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: 'https://megacredenciamento.com.br' }]
}
