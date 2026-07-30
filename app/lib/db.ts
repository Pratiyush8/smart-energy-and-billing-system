// app/lib/db.ts
//
// Durable local storage for payment records via Node's built-in SQLite
// (node:sqlite). No external database service is set up in this project
// (.env.example's DATABASE_URL was never wired to anything, no Postgres
// running locally) — SQLite gives real durability across server restarts
// with zero extra infrastructure.

import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'
import fs from 'node:fs'

const DB_DIR = path.join(process.cwd(), 'data')
const DB_PATH = path.join(DB_DIR, 'payments.db')

declare global {
  var __paymentsDb: DatabaseSync | undefined
}

export function getDb(): DatabaseSync {
  if (!global.__paymentsDb) {
    if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true })

    const db = new DatabaseSync(DB_PATH)
    db.exec(`
      CREATE TABLE IF NOT EXISTS payments (
        order_id       TEXT PRIMARY KEY,
        order_amount   REAL NOT NULL,
        order_currency TEXT NOT NULL DEFAULT 'INR',
        status         TEXT NOT NULL,
        direction      TEXT,
        charge_percent REAL,
        customer_name  TEXT,
        customer_email TEXT,
        customer_phone TEXT,
        payment_id     TEXT,
        transferred    INTEGER NOT NULL DEFAULT 0,
        order_note     TEXT,
        created_at     TEXT NOT NULL,
        updated_at     TEXT
      )
    `)
    global.__paymentsDb = db
  }
  return global.__paymentsDb
}
