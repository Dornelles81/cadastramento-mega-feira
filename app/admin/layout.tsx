import type { Metadata } from 'next'

// As páginas do painel são 'use client' e não podem exportar metadata: o noindex
// de todas elas mora aqui.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children
}
