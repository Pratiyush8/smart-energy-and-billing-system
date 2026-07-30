// app/lib/orderStore.ts
//
// All payment/order records live in SQLite (see db.ts) so they survive
// server restarts and give a real audit trail of every payment attempt.

import { getDb } from './db'

export type Direction = 'B1_TO_B2' | 'B2_TO_B1'

export interface OrderRecord {
  order_id: string
  order_amount: number
  order_currency?: string
  status: string
  direction?: Direction
  charge_percent?: number
  customer_name?: string
  customer_email?: string
  customer_phone?: string
  payment_id?: string
  transferred?: boolean
  order_note?: string
  created_at: string
  updated_at?: string
}

function rowToRecord(row: Record<string, unknown>): OrderRecord {
  return {
    order_id: row.order_id as string,
    order_amount: row.order_amount as number,
    order_currency: (row.order_currency as string) ?? undefined,
    status: row.status as string,
    direction: (row.direction as Direction) ?? undefined,
    charge_percent: (row.charge_percent as number) ?? undefined,
    customer_name: (row.customer_name as string) ?? undefined,
    customer_email: (row.customer_email as string) ?? undefined,
    customer_phone: (row.customer_phone as string) ?? undefined,
    payment_id: (row.payment_id as string) ?? undefined,
    transferred: !!row.transferred,
    order_note: (row.order_note as string) ?? undefined,
    created_at: row.created_at as string,
    updated_at: (row.updated_at as string) ?? undefined,
  }
}

export function saveOrder(order: OrderRecord): void {
  getDb().prepare(`
    INSERT INTO payments (
      order_id, order_amount, order_currency, status, direction, charge_percent,
      customer_name, customer_email, customer_phone, payment_id, transferred,
      order_note, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(order_id) DO UPDATE SET
      order_amount   = excluded.order_amount,
      order_currency = excluded.order_currency,
      status         = excluded.status,
      direction      = excluded.direction,
      charge_percent = excluded.charge_percent,
      customer_name  = excluded.customer_name,
      customer_email = excluded.customer_email,
      customer_phone = excluded.customer_phone,
      payment_id     = excluded.payment_id,
      transferred    = excluded.transferred,
      order_note     = excluded.order_note,
      updated_at     = excluded.updated_at
  `).run(
    order.order_id,
    order.order_amount,
    order.order_currency ?? 'INR',
    order.status,
    order.direction ?? null,
    order.charge_percent ?? null,
    order.customer_name ?? null,
    order.customer_email ?? null,
    order.customer_phone ?? null,
    order.payment_id ?? null,
    order.transferred ? 1 : 0,
    order.order_note ?? null,
    order.created_at,
    order.updated_at ?? null,
  )
}

export function getOrder(orderId: string): OrderRecord | undefined {
  const row = getDb().prepare('SELECT * FROM payments WHERE order_id = ?').get(orderId)
  return row ? rowToRecord(row) : undefined
}

export function listOrders(limit = 100): OrderRecord[] {
  const rows = getDb().prepare('SELECT * FROM payments ORDER BY created_at DESC LIMIT ?').all(limit)
  return rows.map(rowToRecord)
}

export function updateOrder(orderId: string, patch: Partial<OrderRecord>): OrderRecord | undefined {
  const existing = getOrder(orderId)
  if (!existing) return undefined
  const updated: OrderRecord = { ...existing, ...patch, updated_at: new Date().toISOString() }
  saveOrder(updated)
  return updated
}
