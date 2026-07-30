// app/api/cashfree/mark-transferred/route.ts
//
// The webhook (server-to-server) is the primary way an order gets flagged
// `transferred` in the DB, but it can't reach a localhost dev server. The
// payment-status page falls back to triggering the Flask transfer directly
// from the browser — this endpoint lets it report that success back so the
// database stays accurate instead of always showing transferred: false.

import { NextRequest, NextResponse } from 'next/server'
import { getOrder, updateOrder } from '@/app/lib/orderStore'

export async function POST(request: NextRequest) {
  try {
    const { order_id } = await request.json()

    if (!order_id) {
      return NextResponse.json({ success: false, error: 'order_id is required' }, { status: 400 })
    }

    const order = getOrder(order_id)
    if (!order) {
      return NextResponse.json({ success: false, error: 'Unknown order' }, { status: 404 })
    }
    if (order.status !== 'PAID') {
      return NextResponse.json({ success: false, error: 'Order is not marked PAID' }, { status: 409 })
    }

    updateOrder(order_id, { transferred: true })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error marking order as transferred:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
