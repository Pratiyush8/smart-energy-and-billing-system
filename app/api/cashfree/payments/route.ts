// app/api/cashfree/payments/route.ts
//
// Read-only view over the persisted payment records (SQLite, see db.ts) —
// useful for confirming payments are actually being saved, and as a basis
// for a future admin/history screen.

import { NextResponse } from 'next/server'
import { listOrders } from '@/app/lib/orderStore'

export async function GET() {
  const orders = listOrders()
  return NextResponse.json({ success: true, count: orders.length, payments: orders })
}
