import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma/client'

let client: PrismaClient | undefined

export function dbConfigured() {
  return Boolean(process.env.DATABASE_URL?.trim())
}

export function db() {
  if (!client) {
    const connectionString = process.env.DATABASE_URL?.trim()
    if (!connectionString) throw new Error('DATABASE_URL is not configured')
    client = new PrismaClient({
      adapter: new PrismaPg({ connectionString, max: 3, connectionTimeoutMillis: 5_000 }),
    })
  }
  return client
}
