// app/api/cashfree/webhook/route.ts

import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { CASHFREE_CONFIG } from '@/app/lib/cashfreeConfig'
import { getOrder, updateOrder } from '@/app/lib/orderStore'

// Cashfree signs webhooks as base64(HMAC-SHA256(secret, timestamp + rawBody)).
// Must be verified against the RAW body text — parsing to JSON first and
// re-stringifying would change byte order/whitespace and break the check.
function isValidSignature(rawBody: string, timestamp: string, signature: string): boolean {
  if (!CASHFREE_CONFIG.CLIENT_SECRET || !timestamp || !signature) return false
  const expected = crypto
    .createHmac('sha256', CASHFREE_CONFIG.CLIENT_SECRET)
    .update(timestamp + rawBody)
    .digest('base64')
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
  } catch {
    // Buffers of different length -> not equal, not a real error
    return false
  }
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text()

  const signature = request.headers.get('x-webhook-signature') || ''
  const timestamp = request.headers.get('x-webhook-timestamp') || ''

  if (!isValidSignature(rawBody, timestamp, signature)) {
    console.error('Cashfree webhook: signature verification failed')
    return NextResponse.json({ success: false, error: 'Invalid signature' }, { status: 401 })
  }

  let body: { type?: string; data?: { order?: { order_id?: string }; payment?: { payment_status?: string; cf_payment_id?: string } } }
  try {
    body = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON' }, { status: 400 })
  }

  // Cashfree's actual webhook shape: { type, data: { order, payment, ... } }
  const orderId: string | undefined = body?.data?.order?.order_id
  const paymentStatus: string | undefined = body?.data?.payment?.payment_status
  const paymentId: string | undefined = body?.data?.payment?.cf_payment_id

  console.log('Cashfree webhook:', { type: body?.type, orderId, paymentStatus })

  if (!orderId) {
    return NextResponse.json({ success: false, error: 'Missing order_id' }, { status: 400 })
  }

  const localOrder = getOrder(orderId)
  const isPaid = paymentStatus === 'SUCCESS'

  updateOrder(orderId, {
    status: isPaid ? 'PAID' : (paymentStatus || 'UNKNOWN'),
    payment_id: paymentId,
  })

  // Trigger the battery transfer exactly once per paid order.
  if (isPaid && localOrder && !localOrder.transferred) {
    if (localOrder.direction && localOrder.charge_percent != null) {
      try {
        const res = await fetch(`${CASHFREE_CONFIG.FLASK_API_URL}/api/battery/transfer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount: localOrder.charge_percent, direction: localOrder.direction }),
        })
        const result = await res.json()
        if (result.success) {
          updateOrder(orderId, { transferred: true })
        } else {
          console.error('Battery transfer failed after payment:', result.message)
        }
      } catch (err) {
        console.error('Error calling battery transfer from webhook:', err)
      }
    } else {
      console.error('Cashfree webhook: no direction/charge_percent found for order', orderId)
    }
  }

  // Always ack with 200 once the signature is valid — Cashfree retries
  // on non-2xx, and our transfer trigger above is already idempotent.
  return NextResponse.json({ success: true })
}
