// app/api/cashfree/order-status/route.ts

import { NextRequest, NextResponse } from 'next/server'
import { CASHFREE_CONFIG, getCashfreeHeaders } from '@/app/lib/cashfreeConfig'
import { cashfreeFetch } from '@/app/lib/cashfreeFetch'
import { updateOrder } from '@/app/lib/orderStore'

export async function GET(request: NextRequest) {
  try {
    const orderId = request.nextUrl.searchParams.get('order_id')

    if (!orderId) {
      return NextResponse.json(
        { success: false, error: 'order_id is required' },
        { status: 400 }
      )
    }

    if (!CASHFREE_CONFIG.CLIENT_ID || !CASHFREE_CONFIG.CLIENT_SECRET) {
      return NextResponse.json(
        { success: false, error: 'Payment gateway not configured' },
        { status: 500 }
      )
    }

    // Ask Cashfree for the authoritative order status — never trust
    // query params from a redirect URL, they can be tampered with.
    const response = await cashfreeFetch(`${CASHFREE_CONFIG.API_BASE_URL}/orders/${orderId}`, {
      method: 'GET',
      headers: getCashfreeHeaders()
    })

    const data = await response.json()

    if (!response.ok) {
      console.error('Cashfree order-status error:', { status: response.status, data })
      return NextResponse.json(
        { success: false, error: data.message || 'Failed to fetch order status' },
        { status: response.status }
      )
    }

    // Keep our local record in sync
    const localOrder = updateOrder(orderId, { status: data.order_status })

    return NextResponse.json({
      success: true,
      order: {
        order_id: data.order_id,
        order_status: data.order_status,
        order_amount: data.order_amount,
      },
      // Direction / chargePercent from when the order was created, so the
      // caller can trigger the matching battery transfer without having to
      // resend/trust that info from the client.
      transfer: localOrder?.direction && localOrder?.charge_percent != null
        ? { direction: localOrder.direction, chargePercent: localOrder.charge_percent }
        : null,
      transferred: localOrder?.transferred ?? false,
    })

  } catch (error) {
    console.error('Error fetching Cashfree order status:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
