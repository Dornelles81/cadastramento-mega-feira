import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Inter } from 'next/font/google'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages, getTranslations } from 'next-intl/server'
import './globals.css'
import { Providers } from './providers'
import { HTML_LANG, i18nAtivo, isLocale, LOCALE_PADRAO } from '../i18n/config'
import SeletorIdioma from '../components/i18n/SeletorIdioma'
import IdiomaPelaUrl from '../components/i18n/IdiomaPelaUrl'
// import './mega-feira-theme.css' // Temporarily disabled to avoid style conflicts

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter'
})

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Layout')
  return {
    metadataBase: new URL('https://megacredenciamento.com.br'),
    // Título e descrição do SITE, herdados por toda rota que não define os seus.
    // Trocados em 07/09/2026: diziam "Mega Feira - Cadastro Facial", que era o que
    // aparecia na aba do navegador na página institucional.
    // O manifest do PWA NÃO acompanha esta mudança de propósito — ele continua
    // com o nome e o start_url que os aparelhos já instalados conhecem.
    // Textos em messages/<idioma>.json (chave "Layout").
    title: t('title'),
    description: t('description'),
    manifest: '/manifest.json',
    icons: {
      icon: '/icons/icon.svg',
      apple: '/icons/icon.svg',
    },
    other: {
      'mobile-web-app-capable': 'yes',
      'apple-mobile-web-app-capable': 'yes',
      'apple-mobile-web-app-status-bar-style': 'default',
      'apple-mobile-web-app-title': t('appTitle'),
    }
  }
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#7CC69B',
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const locale = await getLocale()
  const t = await getTranslations('Layout')
  // Sem DEFAULT_LOCALE (produção hoje): sem seletor e sem leitura de ?lang=.
  const multilingue = i18nAtivo()
  // Os textos da página inicial (só usados no servidor) e os do painel (entregues
  // por app/admin/layout.tsx) ficam de fora: iriam no HTML de todas as telas,
  // inclusive no cadastro pelo celular.
  const mensagensDoNavegador = Object.fromEntries(
    Object.entries(await getMessages()).filter(([ns]) => ns !== 'Inicio' && !ns.startsWith('Admin'))
  )

  return (
    <html lang={HTML_LANG[isLocale(locale) ? locale : LOCALE_PADRAO]} className={inter.variable}>
      <head>
        <meta name="format-detection" content="telephone=no" />
        <meta name="msapplication-tap-highlight" content="no" />
      </head>
      <body className={`${inter.className} antialiased bg-feira-900 text-white`}>
        <NextIntlClientProvider messages={mensagensDoNavegador}>
          <Providers>
            <div className="min-h-screen">
              {children}
            </div>
          </Providers>

          {multilingue && (
            <>
              <SeletorIdioma />
              <Suspense fallback={null}>
                <IdiomaPelaUrl />
              </Suspense>
            </>
          )}
        </NextIntlClientProvider>

        {/* PWA Install Prompt */}
        <div id="install-prompt" className="hidden fixed bottom-4 left-4 right-4 bg-primary text-white p-4 rounded-lg shadow-lg glow-primary">
          <p className="text-sm mb-2">{t('installPrompt')}</p>
          <div className="flex gap-2">
            <button id="install-btn" className="bg-white text-primary-dark px-3 py-1 rounded text-sm font-medium">
              {t('install')}
            </button>
            <button id="dismiss-btn" className="bg-primary-dark px-3 py-1 rounded text-sm">
              {t('dismiss')}
            </button>
          </div>
        </div>
      </body>
    </html>
  )
}
