/**
 * gpio.ts
 * ════════════════════════════════════════════
 * GPIO Configuration — update ONLY this file
 * to change pins, API URLs, or transfer limits.
 * ════════════════════════════════════════════
 */

export interface GpioPins {
  battery1_read:    number
  battery2_read:    number
  transfer_enable:  number
  transfer_pwm:     number
  status_led:       number
  fault_led:        number
}

export interface TransferConfig {
  maxAmount:    number   // max % per transfer
  minAmount:    number   // min % per transfer
  stepSize:     number   // default slider step
  durationMs:   number   // animation duration
  pwmFrequency: number   // Hz
}

export interface AdcConfig {
  resolution:  number   // bit depth (e.g. 12 → 0–4095)
  voltageRef:  number   // volts
  batteryMaxV: number   // voltage = 100 %
  batteryMinV: number   // voltage = 0 %
}

export interface PollingConfig {
  intervalMs: number
}

export interface ApiConfig {
  baseUrl: string
  endpoints: {
    status:   string
    transfer: string
    reset:    string
  }
}

export interface GpioConfig {
  enabled:  boolean
  pins:     GpioPins
  transfer: TransferConfig
  adc:      AdcConfig
  polling:  PollingConfig
  api:      ApiConfig
}

// ─────────────────────────────────────────────────────────────
//  Edit values below — types will catch mistakes at build time
// ─────────────────────────────────────────────────────────────
const GPIO_CONFIG: GpioConfig = {
  // Set to true when running on real hardware (e.g. Raspberry Pi)
  enabled: false,

  pins: {
    battery1_read:   17,
    battery2_read:   27,
    transfer_enable: 22,
    transfer_pwm:    18,
    status_led:      24,
    fault_led:       25,
  },

  transfer: {
    maxAmount:    50,
    minAmount:     1,
    stepSize:      5,
    durationMs: 3000,
    pwmFrequency: 1000,
  },

  adc: {
    resolution:  12,
    voltageRef:  3.3,
    batteryMaxV: 12.6,
    batteryMinV: 10.0,
  },

  polling: {
    intervalMs: 500,
  },

  api: {
    baseUrl: 'http://localhost:5000',
    endpoints: {
      status:   '/api/battery/status',
      transfer: '/api/battery/transfer',
      reset:    '/api/battery/reset',
    },
  },
}

export default GPIO_CONFIG