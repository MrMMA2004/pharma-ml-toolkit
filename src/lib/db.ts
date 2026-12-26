import 'server-only'
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'
import { PrismaClient } from '../generated/prisma/client'
import { getPrismaLogLevels } from './prisma-log-levels'

const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
  throw new Error('DATABASE_URL environment variable is required')
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: databaseUrl }),
    // Query text and bound parameters can contain user-provided data.
    // Keep verbose query logging in development only.
    log: getPrismaLogLevels(),
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db