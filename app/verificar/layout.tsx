import type { Metadata } from 'next'

// A página do QR Code é 'use client' e não pode exportar metadata. O cabeçalho
// X-Robots-Tag equivalente está em next.config.js.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default function VerificarLayout({ children }: { children: React.ReactNode }) {
  return children
}
