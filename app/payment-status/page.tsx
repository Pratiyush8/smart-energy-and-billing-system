// app/payment-status/page.tsx

'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import GPIO_CONFIG from '../lib/gpio'

const TERMINAL_FAILURE_STATUSES = new Set(['EXPIRED', 'TERMINATED', 'FAILED', 'CANCELLED', 'VOID'])

export default function PaymentStatus() {
  return (
    <Suspense fallback={null}>
      <PaymentStatusInner />
    </Suspense>
  )
}

function PaymentStatusInner() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const orderId = searchParams.get('order_id')
  const [status, setStatus] = useState<'loading' | 'success' | 'failed'>(orderId ? 'loading' : 'failed')
  const [message, setMessage] = useState(orderId ? '' : 'Invalid payment session')
  const transferTriggered = useRef(false)

  useEffect(() => {
    if (!orderId) return

    let cancelled = false

    // Trigger the battery transfer for a confirmed-paid order. The webhook
    // (server-to-server) already does this in production, but it can't
    // reach a localhost dev server, and it may race this poll — the
    // `transferred` flag from order-status makes this idempotent either way.
    const triggerTransfer = async (transfer: { direction: string; chargePercent: number } | null) => {
      if (transferTriggered.current || !transfer) return
      transferTriggered.current = true
      try {
        const { api } = GPIO_CONFIG
        const res = await fetch(`${api.baseUrl}${api.endpoints.transfer}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount: transfer.chargePercent, direction: transfer.direction }),
        })
        const data = await res.json()
        if (data.success) {
          // Tell the DB the transfer actually happened — the webhook
          // can't reach localhost to do this itself.
          await fetch('/api/cashfree/mark-transferred', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order_id: orderId }),
          }).catch(() => {})
        } else {
          console.error('Battery transfer failed after payment:', data.message)
        }
      } catch (err) {
        console.error('Error triggering battery transfer:', err)
      }
    }

    const checkOrderStatus = async () => {
      try {
        const response = await fetch(`/api/cashfree/order-status?order_id=${orderId}`)
        const data = await response.json()
        if (cancelled) return

        if (data.success && data.order) {
          const orderStatus = data.order.order_status

          if (orderStatus === 'PAID') {
            setStatus('success')
            setMessage('Payment successful! Your battery transfer will begin shortly.')
            if (!data.transferred) {
              await triggerTransfer(data.transfer)
            }
            setTimeout(() => router.push('/'), 5000)
          } else if (TERMINAL_FAILURE_STATUSES.has(orderStatus)) {
            setStatus('failed')
            setMessage(`Payment ${orderStatus.toLowerCase()}. Please try again.`)
            setTimeout(() => router.push('/'), 5000)
          } else {
            // ACTIVE / PENDING — still processing
            setStatus('loading')
            setMessage('Payment is being processed...')
            setTimeout(checkOrderStatus, 3000)
          }
        } else {
          setStatus('failed')
          setMessage('Unable to verify payment status.')
          setTimeout(() => router.push('/'), 5000)
        }
      } catch {
        if (cancelled) return
        setStatus('failed')
        setMessage('Error checking payment status.')
        setTimeout(() => router.push('/'), 5000)
      }
    }

    checkOrderStatus()

    return () => { cancelled = true }
  }, [orderId, router])

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      background: '#0a0e1a',
      color: '#e8f0fe',
      padding: '20px'
    }}>
      <div style={{
        background: '#0f1520',
        border: '1px solid #1a2a45',
        borderRadius: '20px',
        padding: '40px',
        maxWidth: '500px',
        width: '100%',
        textAlign: 'center'
      }}>
        {status === 'loading' && (
          <>
            <div style={{ fontSize: '4rem', marginBottom: '20px' }}>⏳</div>
            <h2 style={{ color: '#f5b840', marginBottom: '10px' }}>Processing Payment</h2>
            <p style={{ color: '#5a8a6a' }}>{message}</p>
            <div style={{
              marginTop: '30px',
              width: '100%',
              height: '4px',
              background: '#1a2a45',
              borderRadius: '2px',
              overflow: 'hidden'
            }}>
              <div style={{
                width: '100%',
                height: '100%',
                background: 'linear-gradient(90deg, #16a97a, #f5b840)',
                animation: 'loading 2s infinite'
              }} />
            </div>
          </>
        )}

        {status === 'success' && (
          <>
            <div style={{ fontSize: '4rem', marginBottom: '20px' }}>✅</div>
            <h2 style={{ color: '#16a97a', marginBottom: '10px' }}>Payment Successful!</h2>
            <p style={{ color: '#5a8a6a' }}>{message}</p>
            <p style={{ color: '#334', marginTop: '10px', fontSize: '0.9rem' }}>
              Redirecting to home...
            </p>
          </>
        )}

        {status === 'failed' && (
          <>
            <div style={{ fontSize: '4rem', marginBottom: '20px' }}>❌</div>
            <h2 style={{ color: '#e04848', marginBottom: '10px' }}>Payment Failed</h2>
            <p style={{ color: '#5a8a6a' }}>{message}</p>
            <button
              onClick={() => router.push('/')}
              style={{
                marginTop: '20px',
                padding: '12px 30px',
                background: '#16a97a',
                border: 'none',
                borderRadius: '10px',
                color: 'white',
                fontSize: '1rem',
                fontWeight: '600',
                cursor: 'pointer',
                transition: 'background 0.2s'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = '#12c98f'}
              onMouseLeave={(e) => e.currentTarget.style.background = '#16a97a'}
            >
              Try Again
            </button>
          </>
        )}
      </div>

      <style>{`
        @keyframes loading {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
  )
}