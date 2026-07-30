// app/api/cashfree/create-order/route.ts

import { NextRequest, NextResponse } from 'next/server'
import { CASHFREE_CONFIG, getCashfreeHeaders, PaymentOrder } from '@/app/lib/cashfreeConfig'
import { cashfreeFetch } from '@/app/lib/cashfreeFetch'
import { saveOrder } from '@/app/lib/orderStore'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { amount, customerId, customerName, customerEmail, customerPhone, direction, chargePercent } = body

    // Check if credentials are configured
    if (!CASHFREE_CONFIG.CLIENT_ID || !CASHFREE_CONFIG.CLIENT_SECRET) {
      console.error('Cashfree credentials not configured')
      return NextResponse.json(
        { success: false, error: 'Payment gateway not configured' },
        { status: 500 }
      )
    }

    if (!amount || amount <= 0) {
      return NextResponse.json(
        { success: false, error: 'Invalid amount' },
        { status: 400 }
      )
    }

    if (direction !== 'B1_TO_B2' && direction !== 'B2_TO_B1') {
      return NextResponse.json(
        { success: false, error: 'Invalid direction' },
        { status: 400 }
      )
    }

    // Generate unique order ID
    const orderId = `ORDER_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`

    // Prepare order data
    const orderData: PaymentOrder = {
      order_id: orderId,
      order_amount: Math.round(amount * 100) / 100,
      order_currency: 'INR',
      customer_details: {
        customer_id: customerId || `CUST_${Date.now()}`,
        customer_name: customerName || 'Customer',
        customer_email: customerEmail || 'customer@example.com',
        customer_phone: customerPhone || '9999999999'
      },
      order_meta: {
        return_url: `${CASHFREE_CONFIG.RETURN_URL}?order_id={order_id}`,
        notify_url: CASHFREE_CONFIG.NOTIFY_URL
      },
      order_note: JSON.stringify({
        direction,
        chargePercent,
        timestamp: new Date().toISOString()
      })
    }

    // Call Cashfree API to create order
    const response = await cashfreeFetch(`${CASHFREE_CONFIG.API_BASE_URL}/orders`, {
      method: 'POST',
      headers: getCashfreeHeaders(),
      body: JSON.stringify(orderData)
    })

    const data = await response.json()

    if (!response.ok) {
      console.error('Cashfree API error:', {
        status: response.status,
        data: data
      })

      if (response.status === 401) {
        return NextResponse.json(
          { success: false, error: 'Payment gateway authentication failed. Check your Cashfree sandbox credentials.' },
          { status: 401 }
        )
      }

      return NextResponse.json(
        { success: false, error: data.message || 'Failed to create payment order' },
        { status: response.status }
      )
    }

    // Persist the order so the webhook / status check / payment history
    // can find it later, even across a server restart.
    saveOrder({
      order_id: orderId,
      order_amount: orderData.order_amount,
      order_currency: orderData.order_currency,
      status: 'PENDING',
      direction,
      charge_percent: chargePercent,
      customer_name: orderData.customer_details.customer_name,
      customer_email: orderData.customer_details.customer_email,
      customer_phone: orderData.customer_details.customer_phone,
      order_note: orderData.order_note,
      created_at: new Date().toISOString()
    })

    return NextResponse.json({
      success: true,
      order_id: orderId,
      payment_session_id: data.payment_session_id,
      order_amount: orderData.order_amount
    })

  } catch (error) {
    console.error('Error creating Cashfree order:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
