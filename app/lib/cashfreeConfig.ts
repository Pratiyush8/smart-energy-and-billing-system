// app/lib/cashfreeConfig.ts

export const CASHFREE_CONFIG = {
  // Sandbox credentials - Get from https://sandbox.cashfree.com/
  // NOTE: server-only env vars (no NEXT_PUBLIC_ prefix) — these must never
  // reach the client bundle since CLIENT_SECRET is a real secret.
  CLIENT_ID: process.env.CASHFREE_CLIENT_ID || '',
  CLIENT_SECRET: process.env.CASHFREE_CLIENT_SECRET || '',
  ENVIRONMENT: 'sandbox' as 'sandbox' | 'production',

  // API endpoints
  API_BASE_URL: 'https://sandbox.cashfree.com/pg',

  // Return URLs
  RETURN_URL: process.env.NEXT_PUBLIC_CASHFREE_RETURN_URL || 'http://localhost:3000/payment-status',
  NOTIFY_URL: process.env.NEXT_PUBLIC_CASHFREE_NOTIFY_URL || 'http://localhost:3000/api/cashfree/webhook',

  // Flask battery backend — used server-side by the webhook to trigger transfers
  FLASK_API_URL: process.env.FLASK_API_URL || 'http://localhost:5000',

  // Order expiry (in minutes)
  ORDER_EXPIRY_MINUTES: 10
}

export const getCashfreeHeaders = () => {
  return {
    'Content-Type': 'application/json',
    'x-api-version': '2022-09-01',
    'x-client-id': CASHFREE_CONFIG.CLIENT_ID,
    'x-client-secret': CASHFREE_CONFIG.CLIENT_SECRET
  }
}

export interface PaymentOrder {
  order_id: string
  order_amount: number
  order_currency: string
  customer_details: {
    customer_id: string
    customer_name: string
    customer_email: string
    customer_phone: string
  }
  order_meta?: {
    return_url: string
    notify_url: string
  }
  order_note?: string
}