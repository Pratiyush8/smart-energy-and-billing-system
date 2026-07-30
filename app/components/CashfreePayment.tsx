// app/components/CashfreePayment.tsx

'use client'

import { useEffect, useState } from 'react'

interface CashfreePaymentProps {
  paymentSessionId: string
  onSuccess: () => void
  onFailure: (error: unknown) => void
  isOpen: boolean
}

interface CashfreeCheckoutResult {
  order?: { orderId?: string; orderStatus?: string }
  error?: { message?: string }
}

interface CashfreeInstance {
  checkout: (options: {
    paymentSessionId: string
    redirectTarget: '_self' | '_blank' | '_modal'
  }) => Promise<CashfreeCheckoutResult>
}

declare global {
  interface Window {
    Cashfree: new (options: { mode: 'sandbox' | 'production' }) => CashfreeInstance
  }
}

export default function CashfreePayment({ 
  paymentSessionId, 
  onSuccess, 
  onFailure, 
  isOpen 
}: CashfreePaymentProps) {
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !paymentSessionId) return

    const loadCashfreeSDK = async () => {
      try {
        // Check if SDK is already loaded
        if (window.Cashfree) {
          console.log('Cashfree SDK already loaded')
          initializePayment()
          return
        }

        // Load Cashfree SDK
        const script = document.createElement('script')
        script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js'
        script.async = true
        
        script.onload = () => {
          console.log('Cashfree SDK loaded successfully')
          initializePayment()
        }
        
        script.onerror = () => {
          setError('Failed to load payment gateway')
          onFailure(new Error('Failed to load Cashfree SDK'))
        }
        
        document.body.appendChild(script)
      } catch (err) {
        console.error('Error loading Cashfree:', err)
        setError('Failed to initialize payment')
        onFailure(err)
      }
    }

    const initializePayment = () => {
      try {
        if (!window.Cashfree) {
          throw new Error('Cashfree SDK not available')
        }

        const cashfree = new window.Cashfree({
          mode: 'sandbox' // Change to 'production' for live
        })

        console.log('Opening Cashfree checkout with session:', paymentSessionId)

        // v3 SDK returns a Promise. With redirectTarget '_self' the whole
        // page navigates to Cashfree's hosted checkout, so this promise
        // usually never resolves here — final confirmation happens back on
        // the return_url (payment-status page) instead. This only fires
        // for pre-redirect failures (e.g. an invalid/expired session).
        cashfree.checkout({
          paymentSessionId: paymentSessionId,
          redirectTarget: '_self',
        }).then((result) => {
          if (result?.error) {
            console.error('Payment failed:', result.error)
            onFailure(result.error)
          }
        }).catch((err) => {
          console.error('Checkout error:', err)
          onFailure(err)
        })

        setIsLoading(false)
      } catch (err) {
        console.error('Error initializing payment:', err)
        setError('Failed to initialize payment')
        onFailure(err)
      }
    }

    loadCashfreeSDK()

    return () => {
      // Cleanup
      setIsLoading(true)
    }
  }, [paymentSessionId, isOpen, onSuccess, onFailure])

  if (!isOpen) return null

  return (
    <div className="cashfree-overlay">
      <div className="cashfree-container">
        {isLoading && (
          <div className="cashfree-loading">
            <div className="spinner"></div>
            <p>Opening payment window...</p>
          </div>
        )}
        {error && (
          <div className="cashfree-error">
            <p>❌ {error}</p>
            <button onClick={() => window.location.reload()}>Retry</button>
          </div>
        )}
      </div>

      <style>{`
        .cashfree-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.8);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
        }
        .cashfree-container {
          background: #0a1628;
          padding: 40px;
          border-radius: 20px;
          border: 1px solid #1a2a45;
          min-width: 300px;
          text-align: center;
        }
        .cashfree-loading {
          color: #e8f0fe;
        }
        .spinner {
          border: 4px solid #1a2a45;
          border-top: 4px solid #16a97a;
          border-radius: 50%;
          width: 50px;
          height: 50px;
          animation: spin 1s linear infinite;
          margin: 0 auto 20px;
        }
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        .cashfree-error {
          color: #e04848;
        }
        .cashfree-error button {
          margin-top: 15px;
          padding: 10px 20px;
          background: #16a97a;
          border: none;
          border-radius: 8px;
          color: white;
          cursor: pointer;
          font-weight: 600;
        }
      `}</style>
    </div>
  )
}