/**
 * gpio.ts (DAB VERSION)
 * ════════════════════════════════════════════
 * Updated for DAB (Dual Active Bridge) control
 * ════════════════════════════════════════════
 */

export interface GpioPins {
  battery1_read:    number
  battery2_read:    number
  pwm_primary:      number   // Primary bridge PWM
  pwm_secondary:    number   // Secondary bridge PWM
  status_led:       number
  fault_led:        number
}

export interface DABConfig {
  maxPower:      number   // %
  minPower:      number   // %
  stepSize:      number
  maxPhaseShift: number   // degrees (usually 90)
  pwmFrequency:  number   // Hz
}

export interface AdcConfig {
  resolution:  number
  voltageRef:  number
  batteryMaxV: number
  batteryMinV: number
}

export interface PollingConfig {
  intervalMs: number
}

export interface ApiConfig {
  baseUrl: string
  endpoints: {
    status: string
    start:  string
    stop:   string
    reset:  string
  }
}

export interface GpioConfig {
  enabled:  boolean
  pins:     GpioPins
  dab:      DABConfig
  adc:      AdcConfig
  polling:  PollingConfig
  api:      ApiConfig
}

// ─────────────────────────────────────────────
// ✅ DAB CONFIGURATION
// ─────────────────────────────────────────────
const GPIO_CONFIG: GpioConfig = {
  enabled: false, // set true on Raspberry Pi / hardware

  pins: {
    battery1_read: 17,
    battery2_read: 27,

    // PWM outputs (for DAB bridges)
    pwm_primary:   18,
    pwm_secondary: 19,

    status_led: 24,
    fault_led:  25,
  },

  dab: {
    maxPower:      100,
    minPower:        1,
    stepSize:        5,
    maxPhaseShift:  90,   // DAB limit
    pwmFrequency: 20000,  // 20 kHz (matches your C2000 code)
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
      status: '/api/status',
      start:  '/api/dab/start',
      stop:   '/api/dab/stop',
      reset:  '/api/reset',
    },
  },
}

export default GPIO_CONFIG