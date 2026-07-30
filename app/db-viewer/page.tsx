// app/db-viewer/page.tsx
//
// Minimal read-only view of the payments table (backed by data/payments.db)
// for local debugging — no external tool or upload needed, just the dev
// server you already have running.

'use client'

import { useEffect, useState } from 'react'

interface PaymentRecord {
  order_id: string
  order_amount: number
  order_currency: string
  status: string
  direction?: string
  charge_percent?: number
  customer_name?: string
  customer_email?: string
  customer_phone?: string
  payment_id?: string
  transferred: boolean
  order_note?: string
  created_at: string
  updated_at?: string
}

const COLUMNS: (keyof PaymentRecord)[] = [
  'order_id', 'order_amount', 'status', 'direction', 'charge_percent',
  'transferred', 'customer_name', 'payment_id', 'created_at', 'updated_at',
]

export default function DbViewer() {
  const [payments, setPayments] = useState<PaymentRecord[]>([])
  const [loading,  setLoading]  = useState(true)
  const [error,    setError]    = useState('')

  const load = async () => {
    try {
      const res = await fetch('/api/cashfree/payments', { cache: 'no-store' })
      const data = await res.json()
      if (data.success) {
        setPayments(data.payments)
        setError('')
      } else {
        setError(data.error ?? 'Failed to load payments')
      }
    } catch {
      setError('Failed to reach the API')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    const id = setInterval(load, 5000)
    return () => clearInterval(id)
  }, [])

  return (
    <div style={{ minHeight: '100vh', background: '#0a0e1a', color: '#e8f0fe', padding: '24px', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <h1 style={{ fontSize: '1.3rem', margin: 0 }}>💾 Payments Database</h1>
        <button
          onClick={load}
          style={{ background: '#16a97a', border: 'none', borderRadius: '8px', color: 'white', padding: '8px 16px', cursor: 'pointer', fontWeight: 600 }}
        >
          Refresh
        </button>
      </div>

      <p style={{ color: '#5a8a6a', fontSize: '0.85rem', marginTop: 0 }}>
        {loading ? 'Loading…' : `${payments.length} record(s) — auto-refreshes every 5s — source: data/payments.db`}
      </p>

      {error && (
        <div style={{ background: '#2a1010', border: '1px solid #e04848', borderRadius: '10px', padding: '12px 16px', color: '#f5a0a0', marginBottom: '16px' }}>
          ⚠ {error}
        </div>
      )}

      <div style={{ overflowX: 'auto', border: '1px solid #1a2a45', borderRadius: '12px' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
          <thead>
            <tr style={{ background: '#0f1520' }}>
              {COLUMNS.map(col => (
                <th key={col} style={{ textAlign: 'left', padding: '10px 14px', borderBottom: '1px solid #1a2a45', color: '#8ab0d8' }}>
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {payments.map(p => (
              <tr key={p.order_id} style={{ borderBottom: '1px solid #101a2c' }}>
                {COLUMNS.map(col => {
                  const value = p[col]
                  const isBool = col === 'transferred'
                  return (
                    <td key={col} style={{ padding: '10px 14px', color: isBool ? (value ? '#16c98f' : '#e04848') : '#c8d8f0' }}>
                      {isBool ? (value ? '✓ yes' : '✗ no') : (value ?? '—')}
                    </td>
                  )
                })}
              </tr>
            ))}
            {!loading && payments.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length} style={{ padding: '20px', textAlign: 'center', color: '#556' }}>
                  No payment records yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
