import { PrismaClient } from '@prisma/client'
import { assertPreviewDbSeguro } from './preview-db-guard'

// No-op fora de VERCEL_ENV === 'preview' (ver lib/preview-db-guard.ts).
assertPreviewDbSeguro()

const globalForPrisma = global as unknown as {
  prisma: PrismaClient | undefined
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
