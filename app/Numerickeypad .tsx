'use client'
import { useState, useEffect, useCallback } from 'react'

// ─────────────────────────────────────────────────────────────
//  Types
// ─────────────────────────────────────────────────────────────
interface NumericKeypadProps {
  value?:          string
  label?:          string
  isTransferring?: boolean
  onTransfer:      (value: string) => void
  onClose:         () => void
}

type KeyValue = '0'|'1'|'2'|'3'|'4'|'5'|'6'|'7'|'8'|'9'|'.'|'backspace'|'clear'

// ─────────────────────────────────────────────────────────────
//  Component
// ─────────────────────────────────────────────────────────────
export default function NumericKeypad({
  value          = '',
  label          = 'Enter Amount',
  isTransferring = false,
  onTransfer,
  onClose,
}: NumericKeypadProps) {

  const [current, setCurrent] = useState<string>(value?.toString() ?? '')

  // ── Key press logic ──────────────────────────────────────
  const press = useCallback((key: KeyValue) => {
    setCurrent((prev: string) => {
      if (key === 'backspace')               return prev.slice(0, -1)
      if (key === 'clear')                   return ''
      if (key === '.' && prev.includes('.')) return prev
      if (prev === '0' && key !== '.')       return key
      if (prev.length >= 10)                 return prev
      return prev + key
    })
  }, [])

  // ── Confirm — always fire, parent decides validity ───────
  const handleTransfer = useCallback(() => {
    if (isTransferring) return
    onTransfer(current)
  }, [isTransferring, current, onTransfer])

  // ── Physical keyboard ────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') press(e.key as KeyValue)
      else if (e.key === '.')         press('.')
      else if (e.key === 'Backspace') press('backspace')
      else if (e.key === 'Escape')    onClose()
      else if (e.key === 'Enter')     handleTransfer()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [press, handleTransfer, onClose])

  const keys: KeyValue[] = [
    '7','8','9',
    '4','5','6',
    '1','2','3',
    '.','0','backspace',
  ]

  return (
    <>
      <div className="kp-backdrop" onClick={onClose} />

      <div className="kp-drawer">

        <div className="kp-handle-wrap" onClick={onClose}>
          <div className="kp-handle" />
        </div>

        <div className="kp-top-bar">
          <span className="kp-field-label">{label}</span>
          <button className="kp-x" onClick={onClose} aria-label="Close keypad">✕</button>
        </div>

        <div className="kp-amount-row">
          <span className="kp-rs">₹</span>
          <span className="kp-amount">{current || '0'}</span>
        </div>

        <div className="kp-keys">
          {keys.map((k) => (
            <button
              key={k}
              className={`kp-btn${k === 'backspace' ? ' kp-back' : ''}`}
              onClick={() => press(k)}
              aria-label={k === 'backspace' ? 'Backspace' : k}
            >
              {k === 'backspace' ? '⌫' : k}
            </button>
          ))}

          <button
            className="kp-btn kp-clr"
            onClick={() => press('clear')}
            aria-label="Clear"
          >C</button>

          <button
            className="kp-btn kp-transfer"
            disabled={isTransferring || current === '' || current === '0'}
            onClick={handleTransfer}
            aria-label="Start Transfer"
          >
            {isTransferring ? '⏳ Transferring…' : '⚡ Start Transfer'}
          </button>
        </div>
      </div>

      <style>{`
        .kp-backdrop {
          position:fixed; inset:0;
          background:rgba(0,0,0,0.50);
          z-index:9998;
          animation:kpFadeIn 0.22s ease;
        }
        @keyframes kpFadeIn { from{opacity:0} to{opacity:1} }

        .kp-drawer {
          position:fixed; bottom:0; left:0; right:0;
          background:#ffffff;
          border-radius:22px 22px 0 0;
          box-shadow:0 -8px 40px rgba(0,0,0,0.22);
          z-index:9999;
          padding:0 20px 32px;
          animation:kpRise 0.32s cubic-bezier(.22,1,.36,1);
        }
        @keyframes kpRise {
          from{transform:translateY(100%);opacity:0.7}
          to{transform:translateY(0);opacity:1}
        }

        .kp-handle-wrap {
          display:flex; justify-content:center;
          padding:12px 0 8px; cursor:pointer;
        }
        .kp-handle {
          width:42px; height:5px;
          background:#dde2ea; border-radius:99px;
          transition:background 0.15s;
        }
        .kp-handle-wrap:hover .kp-handle { background:#bbc4d0; }

        .kp-top-bar {
          display:flex; justify-content:space-between; align-items:center;
          margin-bottom:14px;
        }
        .kp-field-label {
          font-size:0.78rem; font-weight:700;
          text-transform:uppercase; letter-spacing:0.12em; color:#8a96a8;
        }
        .kp-x {
          background:#f2f4f8; border:none; border-radius:50%;
          width:32px; height:32px; cursor:pointer;
          font-size:0.85rem; color:#666;
          display:flex; align-items:center; justify-content:center;
          transition:background 0.15s,color 0.15s;
        }
        .kp-x:hover { background:#ffe0e0; color:#e04848; }

        .kp-amount-row {
          display:flex; align-items:baseline; gap:8px;
          background:#f6f8fc; border-radius:14px;
          padding:14px 20px; margin-bottom:18px;
          border:1.5px solid #e4eaf4;
        }
        .kp-rs { font-size:1.5rem; font-weight:800; color:#16a97a; line-height:1; }
        .kp-amount {
          font-size:2.4rem; font-weight:700; color:#111827;
          letter-spacing:0.03em; flex:1; text-align:right; line-height:1;
        }

        .kp-keys {
          display:grid;
          grid-template-columns:repeat(3,1fr);
          gap:10px;
        }
        .kp-btn {
          background:#f3f5fa; border:1.5px solid #e2e8f2;
          border-radius:14px; color:#1a1f2e;
          font-size:1.35rem; font-weight:600;
          padding:15px 0; cursor:pointer;
          transition:background 0.1s,transform 0.08s;
          user-select:none;
        }
        .kp-btn:hover  { background:#e8edf8; }
        .kp-btn:active { transform:scale(0.92); }

        .kp-back { color:#d97706; background:#fffbeb; border-color:#fde68a; }
        .kp-back:hover { background:#fef3c7; }

        .kp-clr { color:#dc2626; background:#fff5f5; border-color:#fecaca; }
        .kp-clr:hover { background:#fee2e2; }

        .kp-transfer {
          grid-column:span 2;
          background:linear-gradient(135deg,#16a97a 0%,#0ea870 100%);
          border-color:#16a97a; color:#fff;
          font-size:1rem; font-weight:700; letter-spacing:0.03em;
          border-radius:14px;
          box-shadow:0 4px 18px rgba(22,169,122,0.35);
          transition:filter 0.15s,transform 0.08s,box-shadow 0.15s;
        }
        .kp-transfer:hover:not(:disabled) {
          filter:brightness(1.08);
          box-shadow:0 6px 24px rgba(22,169,122,0.45);
        }
        .kp-transfer:active:not(:disabled) { transform:scale(0.96); }
        .kp-transfer:disabled {
          opacity:0.45; cursor:not-allowed;
          box-shadow:none; filter:none;
        }
      `}</style>
    </>
  )
}