'use client'
import { useState, useEffect, useMemo } from 'react'
import GPIO_CONFIG from './gpio'
import NumericKeypad from '../app/Numerickeypad '
import {
  calculateFromRupees,
  formatRupee,
  RATE_PER_UNIT,
  TAX_PERCENT,
  KWH_PER_PERCENT,
} from './RateConfig'
import './globals.css'

// ─────────────────────────────────────────────────────────────
//  Types
// ─────────────────────────────────────────────────────────────
type ConnectionStatus = 'connecting' | 'connected' | 'error'

interface BatteryStatusResponse {
  battery1:        number
  battery2:        number
  is_transferring: boolean
  gpio_enabled:    boolean
}

interface TransferResponse {
  success:  boolean
  message?: string
}

// ─────────────────────────────────────────────────────────────
//  Page
// ─────────────────────────────────────────────────────────────
export default function Home() {
  const { api, polling } = GPIO_CONFIG

  const [battery1,         setBattery1]         = useState<number>(80)
  const [battery2,         setBattery2]         = useState<number>(20)
  const [isTransferring,   setIsTransferring]   = useState<boolean>(false)
  const [message,          setMessage]          = useState<string>('')
  const [error,            setError]            = useState<string>('')
  const [gpioEnabled,      setGpioEnabled]      = useState<boolean>(GPIO_CONFIG.enabled)
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting')

  // ── Single input: how many ₹ does the user want to transfer ─
  const [rupeeInput, setRupeeInput] = useState<string>('')
  const [keypadOpen, setKeypadOpen] = useState<boolean>(false)

  // ── Poll battery status ──────────────────────────────────
  useEffect(() => {
    const fetchStatus = async (): Promise<void> => {
      try {
        const res = await fetch(`${api.baseUrl}${api.endpoints.status}`)
        if (res.ok) {
          const data: BatteryStatusResponse = await res.json()
          setBattery1(data.battery1)
          setBattery2(data.battery2)
          setIsTransferring(data.is_transferring)
          setGpioEnabled(data.gpio_enabled)
          setConnectionStatus('connected')
        } else {
          setConnectionStatus('error')
        }
      } catch {
        setConnectionStatus('error')
      }
    }
    const id = setInterval(fetchStatus, polling.intervalMs)
    fetchStatus()
    return () => clearInterval(id)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── BILLING CALCULATION ──────────────────────────────────
  //   ₹ entered  ÷  ₹6/unit  =  kWh units
  //   kWh units  ÷  0.05 kWh/%  =  charge % to transfer
  const bill = useMemo(() => {
    const rupees = parseFloat(rupeeInput) || 0
    return calculateFromRupees(rupees)
  }, [rupeeInput])


  // ── Start Transfer ───────────────────────────────────────
  const handleDrawerTransfer = async (val: string): Promise<void> => {
    const rupees = parseFloat(val) || 0
    const result = calculateFromRupees(rupees)

    // Validate before calling API
    if (rupees <= 0) {
      setError('Please enter an amount greater than ₹0')
      setTimeout(() => setError(''), 3000)
      setKeypadOpen(false)
      return
    }
    if (battery1 < result.chargePercent) {
      setError(`Battery 1 needs ${result.chargePercent}% — only ${battery1}% available`)
      setTimeout(() => setError(''), 3000)
      setKeypadOpen(false)
      return
    }

    setRupeeInput(val)
    setKeypadOpen(false)
    setError(''); setMessage('')
    try {
      const res = await fetch(`${api.baseUrl}${api.endpoints.transfer}`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ amount: result.chargePercent }),
      })
      const data: TransferResponse = await res.json()
      if (data.success) {
        setMessage(data.message ?? `Transferred ${result.units} kWh (${result.chargePercent}%)`)
        setTimeout(() => setMessage(''), 4000)
      } else {
        setError(data.message ?? 'Transfer failed')
        setTimeout(() => setError(''), 3000)
      }
    } catch {
      setError('Failed to connect to battery system')
      setTimeout(() => setError(''), 3000)
    }
  }

  // ── Reset ────────────────────────────────────────────────
  const handleReset = async (): Promise<void> => {
    setRupeeInput('')
    try {
      const res  = await fetch(`${api.baseUrl}${api.endpoints.reset}`, { method: 'POST' })
      const data: TransferResponse = await res.json()
      if (data.success) {
        setMessage('Batteries reset successfully')
        setTimeout(() => setMessage(''), 3000)
      }
    } catch {
      setError('Failed to reset batteries')
      setTimeout(() => setError(''), 3000)
    }
  }

  const getBatteryGradient = (lvl: number): string => {
    if (lvl > 60) return 'linear-gradient(90deg,#16a97a 0%,#12c98f 100%)'
    if (lvl > 30) return 'linear-gradient(90deg,#e8a020 0%,#f5b840 100%)'
    return 'linear-gradient(90deg,#e04848 0%,#f06060 100%)'
  }

  // ─────────────────────────────────────────────────────────
  return (
    <div className="app">

      {keypadOpen && (
        <NumericKeypad
          value={rupeeInput}
          label="Enter Amount (₹)"
          isTransferring={isTransferring}
          onTransfer={handleDrawerTransfer}
          onClose={() => setKeypadOpen(false)}
        />
      )}

      {/* Header */}
      <header className="header">
        <div className="header-content">
          <div className="logo">
            <div className="logo-icon">⚡</div>
            <h1>Smart Charge Transfer System</h1>
          </div>
          <div className="status-indicators">
            <div className={`status-badge ${connectionStatus}`}>
              <span className="status-dot" />
              {connectionStatus === 'connected' ? 'Connected' :
               connectionStatus === 'error'     ? 'Disconnected' : 'Connecting...'}
            </div>
            <div className={`gpio-badge ${gpioEnabled ? 'enabled' : 'disabled'}`}>
              <span>🔌</span>{gpioEnabled ? 'GPIO Active' : 'Simulation'}
            </div>
          </div>
        </div>
      </header>

      <main className="main-content">

        {/* Batteries */}
        <div className="battery-section">
          <div className="battery-display">

            <div className="battery-card">
              <div className="battery-header">
                <h2>Battery 1</h2>
                <span className="battery-role source">Source</span>
              </div>
              <div className="battery-visual">
                <div className="battery-container-outer">
                  <div className="battery-body">
                    <div className="battery-fill"
                      style={{ width:`${battery1}%`, background:getBatteryGradient(battery1) }}>
                      <div className="battery-shine" />
                      <div className="battery-percentage">{battery1}%</div>
                    </div>
                  </div>
                  <div className="battery-terminal" />
                </div>
                <div className="battery-info">
                  <div className="info-item">
                    <span className="info-label">Voltage</span>
                    <span className="info-value">{(battery1*0.12).toFixed(1)}V</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Capacity</span>
                    <span className="info-value">{(battery1*50).toFixed(0)}mAh</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="transfer-animation">
              <div className={`transfer-arrow ${isTransferring ? 'active' : ''}`}>
                <div className="arrow-track" />
                <div className="arrow-head">→</div>
                <div className="arrow-track" />
              </div>
              {isTransferring && (
                <div className="transfer-particles">
                  <span className="particle"/><span className="particle"/><span className="particle"/>
                </div>
              )}
              <div className="transfer-label">
                {isTransferring ? `Transferring ${bill.chargePercent}%` : 'Ready'}
              </div>
            </div>

            <div className="battery-card">
              <div className="battery-header">
                <h2>Battery 2</h2>
                <span className="battery-role receiver">Receiver</span>
              </div>
              <div className="battery-visual">
                <div className="battery-container-outer">
                  <div className="battery-body">
                    <div className="battery-fill"
                      style={{ width:`${battery2}%`, background:getBatteryGradient(battery2) }}>
                      <div className="battery-shine" />
                      <div className="battery-percentage">{battery2}%</div>
                    </div>
                  </div>
                  <div className="battery-terminal" />
                </div>
                <div className="battery-info">
                  <div className="info-item">
                    <span className="info-label">Voltage</span>
                    <span className="info-value">{(battery2*0.12).toFixed(1)}V</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Capacity</span>
                    <span className="info-value">{(battery2*50).toFixed(0)}mAh</span>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* ── Billing Panel ── */}
        <div className="rupee-panel">
          <h3>💰 Enter Amount to Transfer</h3>

          {/* Big tap-to-open amount field */}
          <div
            className={`amount-input-box ${isTransferring ? 'disabled' : ''}`}
            onClick={() => !isTransferring && setKeypadOpen(true)}
            role="button" tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && !isTransferring && setKeypadOpen(true)}
          >
            <span className="amount-symbol">₹</span>
            <span className="amount-value">
              {rupeeInput || <span className="amount-placeholder">0.00</span>}
            </span>
            <span className="amount-tap-hint">tap to enter</span>
          </div>

          {/* Live calculated result */}
          {parseFloat(rupeeInput) > 0 && (
            <div className="bill-result">
              <div className="bill-result-row">
                <span className="br-label">Rate</span>
                <span className="br-value">₹{RATE_PER_UNIT} / unit</span>
              </div>
              <div className="bill-result-row">
                <span className="br-label">Units</span>
                <span className="br-value">{bill.units} kWh</span>
              </div>
              <div className="bill-result-row">
                <span className="br-label">Charge to Transfer</span>
                <span className="br-value br-highlight">{bill.chargePercent}%</span>
              </div>
              {TAX_PERCENT > 0 && (
                <div className="bill-result-row">
                  <span className="br-label">Tax ({TAX_PERCENT}%)</span>
                  <span className="br-value">{formatRupee(bill.taxAmount)}</span>
                </div>
              )}
              <div className="bill-result-row bill-total-row">
                <span className="br-label">Total Payable</span>
                <span className="br-value br-total">{formatRupee(bill.total)}</span>
              </div>
            </div>
          )}

          {/* Rate info */}
          <div className="rate-info">
            <span>⚡ ₹{RATE_PER_UNIT}/unit</span>
            <span>·</span>
            <span>{KWH_PER_PERCENT} kWh per 1% charge</span>
            {TAX_PERCENT > 0 && <><span>·</span><span>Tax {TAX_PERCENT}%</span></>}
          </div>
        </div>

        {/* Alerts + Reset */}
        <div className="control-section">
          <div className="action-buttons">
            <button onClick={handleReset} disabled={isTransferring} className="btn-secondary">
              <span className="btn-icon">🔄</span>Reset
            </button>
          </div>
          {message && <div className="alert alert-success"><span className="alert-icon">✓</span>{message}</div>}
          {error   && <div className="alert alert-error"><span className="alert-icon">⚠</span>{error}</div>}
          {battery1 < bill.chargePercent && parseFloat(rupeeInput) > 0 && !isTransferring && (
            <div className="alert alert-warning">
              <span className="alert-icon">⚠️</span>
              Battery 1 needs {bill.chargePercent}% — only {battery1}% available
            </div>
          )}
        </div>

      </main>

      <footer className="footer">
        <p>Smart Energy Metering and Billing System — {gpioEnabled ? 'GPIO Enabled' : 'Simulation Mode'}</p>
      </footer>

      <style>{`
        /* ── Big amount input box ── */
        .amount-input-box {
          cursor: pointer; user-select: none;
          display: flex; align-items: center; gap: 10px;
          background: #0f1520; border: 2px solid #2a3a55;
          border-radius: 14px; padding: 18px 20px;
          margin-bottom: 16px;
          transition: border-color 0.15s, box-shadow 0.15s;
        }
        .amount-input-box:hover  { border-color:#16a97a; box-shadow:0 0 0 3px #16a97a22; }
        .amount-input-box:focus  { outline:none; border-color:#16a97a; box-shadow:0 0 0 3px #16a97a33; }
        .amount-input-box.disabled { opacity:0.5; pointer-events:none; }
        .amount-symbol      { font-size:2rem; font-weight:800; color:#16a97a; line-height:1; }
        .amount-value       { flex:1; font-size:2.4rem; font-weight:700; color:#e8f0fe; line-height:1; }
        .amount-placeholder { color:#334; }
        .amount-tap-hint    { font-size:0.72rem; color:#334; text-transform:uppercase;
                              letter-spacing:0.1em; align-self:flex-end; padding-bottom:4px; }

        /* ── Calculated result card ── */
        .bill-result {
          background: #0d1a12; border: 1px solid #16a97a33;
          border-radius: 12px; padding: 14px 16px; margin-bottom: 14px;
        }
        .bill-result-row {
          display: flex; justify-content: space-between; align-items: center;
          padding: 6px 0; border-bottom: 1px solid #0f1e14;
          font-size: 0.88rem;
        }
        .bill-result-row:last-child { border-bottom: none; }
        .br-label     { color: #5a8a6a; }
        .br-value     { color: #c8f0d8; font-weight: 600; font-family: monospace; }
        .br-highlight { color: #16c98f; font-size: 1.1rem; }
        .bill-total-row { margin-top: 4px; padding-top: 10px;
                          border-top: 1px solid #16a97a44 !important; border-bottom:none !important; }
        .br-total     { color: #16a97a; font-size: 1.2rem; font-weight: 800; }

        /* ── Rate info strip ── */
        .rate-info {
          display: flex; gap: 10px; align-items: center; flex-wrap: wrap;
          font-size: 0.75rem; color: #445; padding: 2px 0;
        }
      `}</style>
    </div>
  )
}