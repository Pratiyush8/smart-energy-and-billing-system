// scripts/view-db.js — dump all payment records for a quick local look.
// Usage: npm run db:view

const { DatabaseSync } = require('node:sqlite')
const path = require('node:path')

const dbPath = path.join(__dirname, '..', 'data', 'payments.db')
const db = new DatabaseSync(dbPath)

const rows = db.prepare('SELECT * FROM payments ORDER BY created_at DESC').all()

console.log(`\n${rows.length} payment record(s) in ${dbPath}\n`)
console.log(JSON.stringify(rows, null, 2))
