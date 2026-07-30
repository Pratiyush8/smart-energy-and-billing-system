/**
 * RateConfig.ts
 * ══════════════════════════════════════════════════════════════
 * Energy billing logic — edit ONLY this file to change pricing.
 *
 * CALCULATION FLOW (₹ → units → charge%):
 *   amountInRupees  ÷  RATE_PER_UNIT  =  kWh units
 *   kWh units       ÷  KWH_PER_PERCENT =  charge % to transfer
 * ══════════════════════════════════════════════════════════════
 */

// ─────────────────────────────────────────────────────────────
//  ⚙️  EDIT THESE VALUES TO CHANGE BILLING
// ─────────────────────────────────────────────────────────────

/** kWh energy per 1% battery charge transferred.
 *  e.g. a 100Ah / 48V battery: 1% ≈ 0.05 kWh */
export const KWH_PER_PERCENT: number = 0.05   // 1% charge = 0.05 kWh

/** Flat rate per kWh unit in ₹ */
export const RATE_PER_UNIT: number = 5        // ₹ 6 per unit

/** Tax % on energy cost (0 = no tax) */
export const TAX_PERCENT: number = 0          // e.g. 18 for 18% GST

// ─────────────────────────────────────────────────────────────
//  Types
// ─────────────────────────────────────────────────────────────
export interface BillingResult {
  /** ₹ amount the user wants to spend */
  rupeeAmount:   number
  /** kWh units that ₹ amount buys */
  units:         number
  /** Battery charge % that will be transferred */
  chargePercent: number
  /** Effective ₹/unit rate */
  rateApplied:   number
  /** Tax amount in ₹ */
  taxAmount:     number
  /** Final total after tax (should equal rupeeAmount if no tax) */
  total:         number
}

// ─────────────────────────────────────────────────────────────
//  Core helpers
// ─────────────────────────────────────────────────────────────

/**
 * Given a rupee amount, calculate how many kWh units it buys.
 *   units = rupees ÷ rate
 *   Example: ₹10 ÷ ₹6/unit = 1.6667 kWh
 */
export function rupeeToUnits(rupees: number, rate = RATE_PER_UNIT): number {
  if (rate <= 0) return 0
  return parseFloat((rupees / rate).toFixed(4))
}

/**
 * Given kWh units, calculate the battery charge % to transfer.
 *   chargePercent = units ÷ KWH_PER_PERCENT
 *   Example: 1.6667 kWh ÷ 0.05 = 33.33%
 */
export function unitsToChargePercent(units: number): number {
  if (KWH_PER_PERCENT <= 0) return 0
  return parseFloat((units / KWH_PER_PERCENT).toFixed(2))
}

/**
 * Master helper: ₹ amount → full billing result.
 * This is the single source of truth used by page.tsx.
 *
 * Example (₹10, rate ₹6/unit, no tax):
 *   units         = 10 ÷ 6         = 1.6667 kWh
 *   chargePercent = 1.6667 ÷ 0.05  = 33.33%
 *   tax           = 0%             = ₹0.00
 *   total                          = ₹10.00
 */
export function calculateFromRupees(
  rupeeAmount: number,
  rate  = RATE_PER_UNIT,
  taxPct= TAX_PERCENT,
): BillingResult {
  const units         = rupeeToUnits(rupeeAmount, rate)
  const chargePercent = unitsToChargePercent(units)
  const taxAmount     = parseFloat(((rupeeAmount * taxPct) / 100).toFixed(2))
  const total         = parseFloat((rupeeAmount + taxAmount).toFixed(2))

  return {
    rupeeAmount,
    units,
    chargePercent,
    rateApplied: rate,
    taxAmount,
    total,
  }
}

/**
 * Format ₹ amount in Indian locale.
 * e.g. 1234.5 → "₹1,234.50"
 */
export function formatRupee(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}