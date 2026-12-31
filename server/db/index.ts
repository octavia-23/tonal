import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { runMigrations } from './schema'

let singletonDb: DatabaseSync | null = null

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
