import type { Metadata } from 'next'

// As páginas de evento são 'use client' e não podem exportar metadata: o noindex
// de todas elas mora aqui.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default function EventosLayout({ children }: { children: React.ReactNode }) {
  return children
}
