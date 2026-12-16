import type { Metadata } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'

// As páginas do painel são 'use client' e não podem exportar metadata: o noindex
// de todas elas mora aqui.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

/**
 * Entrega ao navegador os textos do painel (namespaces "Admin*"), que o layout
 * raiz deixa de fora para não pesar no cadastro pelo celular. Um provider interno
 * SUBSTITUI as mensagens do de fora, por isso vão aqui também os demais textos
 * (ex.: os links de stand).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { Inicio: _soNoServidor, ...mensagens } = await getMessages()
  return <NextIntlClientProvider messages={mensagens}>{children}</NextIntlClientProvider>
}
