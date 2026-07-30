// app/api/cashfree/create-order-test/route.ts

import { NextRequest, NextResponse } from 'next/server'
import { saveOrder } from '@/app/lib/orderStore'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { amount, direction, chargePercent } = body

    if (!amount || amount <= 0) {
      return NextResponse.json(
        { success: false, error: 'Invalid amount' },
        { status: 400 }
      )
    }

    // Generate unique order ID
    const orderId = `TEST_ORDER_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`

    // Store order details
    saveOrder({
      order_id: orderId,
      order_amount: amount,
      status: 'PAID',
      direction,
      charge_percent: chargePercent,
      order_note: JSON.stringify({ direction, chargePercent, timestamp: new Date().toISOString() }),
      created_at: new Date().toISOString()
    })

    // Return response that will trigger the transfer directly
    return NextResponse.json({
      success: true,
      order_id: orderId,
      payment_session_id: `test_session_${orderId}`,
      order_amount: amount,
      test_mode: true,
      // Add a flag to indicate test mode
      is_test: true
    })

  } catch (error) {
    console.error('Error in test order creation:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}