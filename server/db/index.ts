import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createPostgresClient, createSqliteClient, type DbClient } from './client'
import { runMigrations } from './schema'

export type { DbClient, DbDialect, SqlParam } from './client'
export { createPostgresClient, createSqliteClient, toPostgresPlaceholders } from './client'

let singletonDb: DatabaseSync | null = null
let singletonClient: DbClient | null = null

export function openDatabase(dbPath?: string): DatabaseSync {
  const target = dbPath ?? process.env.DATABASE_PATH ?? path.resolve(process.cwd(), 'data', 'tonal.db')
  if (target !== ':memory:') {
    fs.mkdirSync(path.dirname(target), { recursive: true })
  }
  const db = new DatabaseSync(target)
  runMigrations(db)
  return db
}

export function getDb(): DatabaseSync {
  if (!singletonDb) {
    singletonDb = openDatabase()
  }
  return singletonDb
}

/**
 * Selects Neon Serverless Postgres when DATABASE_URL is a postgres:// or
 * postgresql:// URL; otherwise falls back to local Node built-in SQLite.
 */
export async function getDbClient(): Promise<DbClient> {
  if (singletonClient) return singletonClient
  const url = process.env.DATABASE_URL?.trim()
  if (url && /^postgres(ql)?:\/\//i.test(url)) {
    singletonClient = await createPostgresClient(url)
  } else {
    singletonClient = createSqliteClient(getDb())
  }
  return singletonClient
}
