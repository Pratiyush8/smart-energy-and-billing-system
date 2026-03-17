#!/usr/bin/env python3
import lgpio as GPIO
import time
import json
import threading

class BatteryMonitor:
    def __init__(self):
        # GPIO Pin Configuration
        self.BATTERY1_PIN = 17  # GPIO 17 for Battery 1 voltage reading
        self.BATTERY2_PIN = 27  # GPIO 27 for Battery 2 voltage reading
        
        # ── Bidirectional relay/MOSFET control ──────────────────
        # RELAY_FWD: closes circuit for B1 → B2
        # RELAY_REV: closes circuit for B2 → B1
        # (If you only have a single DPDT relay, map both to the same pin
        #  and use the direction flag to control polarity via H-bridge)
        self.RELAY_FWD = 22   # GPIO 22 — B1 → B2 path
        self.RELAY_REV = 26   # GPIO 26 — B2 → B1 path  ← NEW

        # Status LEDs
        self.LED_TRANSFER = 23
        self.LED_BATTERY1 = 24
        self.LED_BATTERY2 = 25

        # Battery data
        self.battery1_level = 80
        self.battery2_level = 20
        self.is_transferring = False
        self.transfer_amount = 0
        self.transfer_direction = 'B1_TO_B2'   # ← NEW
        self.transfer_history = []

        # GPIO chip handle
        self.chip = None
        self.setup_gpio()

    # ─────────────────────────────────────────────────────────
    #  GPIO setup
    # ─────────────────────────────────────────────────────────
    def setup_gpio(self):
        """Initialize GPIO pins using lgpio"""
        try:
            self.chip = GPIO.gpiochip_open(4)

            GPIO.gpio_claim_input(self.chip, self.BATTERY1_PIN)
            GPIO.gpio_claim_input(self.chip, self.BATTERY2_PIN)

            GPIO.gpio_claim_output(self.chip, self.RELAY_FWD)
            GPIO.gpio_claim_output(self.chip, self.RELAY_REV)   # ← NEW
            GPIO.gpio_claim_output(self.chip, self.LED_TRANSFER)
            GPIO.gpio_claim_output(self.chip, self.LED_BATTERY1)
            GPIO.gpio_claim_output(self.chip, self.LED_BATTERY2)

            for pin in (self.RELAY_FWD, self.RELAY_REV,
                        self.LED_TRANSFER, self.LED_BATTERY1, self.LED_BATTERY2):
                GPIO.gpio_write(self.chip, pin, 0)

            print("✓ GPIO initialized successfully (lgpio - Raspberry Pi 5)")
            print(f"  Chip: gpiochip4")
            print(f"  Battery 1 Pin : GPIO {self.BATTERY1_PIN}")
            print(f"  Battery 2 Pin : GPIO {self.BATTERY2_PIN}")
            print(f"  Relay FWD     : GPIO {self.RELAY_FWD}  (B1→B2)")
            print(f"  Relay REV     : GPIO {self.RELAY_REV}  (B2→B1)")
            print(f"  LED Pins      : GPIO {self.LED_TRANSFER}, {self.LED_BATTERY1}, {self.LED_BATTERY2}")
        except Exception as e:
            print(f"✗ GPIO initialization error: {e}")
            print("Running in simulation mode (no actual GPIO control)")
            self.chip = None

    # ─────────────────────────────────────────────────────────
    #  Battery level helpers
    # ─────────────────────────────────────────────────────────
    def read_battery_voltage(self, pin):
        if self.chip:
            try:
                return GPIO.gpio_read(self.chip, pin)
            except:
                return 0
        return 0

    def update_battery_levels(self):
        self.update_status_leds()

    def update_status_leds(self):
        if not self.chip:
            return
        try:
            GPIO.gpio_write(self.chip, self.LED_BATTERY1,
                            1 if self.battery1_level > 50 else
                            1 - GPIO.gpio_read(self.chip, self.LED_BATTERY1))
            GPIO.gpio_write(self.chip, self.LED_BATTERY2,
                            1 if self.battery2_level > 50 else 0)
        except Exception as e:
            print(f"LED update error: {e}")

    # ─────────────────────────────────────────────────────────
    #  Transfer — public entry point
    # ─────────────────────────────────────────────────────────
    def start_transfer(self, amount: int, direction: str = 'B1_TO_B2') -> dict:
        """
        Start a bidirectional charge transfer.

        Parameters
        ----------
        amount    : int   — percentage points to transfer (1-100)
        direction : str   — 'B1_TO_B2' or 'B2_TO_B1'
        """
        if self.is_transferring:
            return {"success": False, "message": "Transfer already in progress"}

        if direction not in ('B1_TO_B2', 'B2_TO_B1'):
            return {"success": False, "message": f"Unknown direction: {direction}"}

        # Identify source / receiver
        if direction == 'B1_TO_B2':
            source_level = self.battery1_level
            source_name  = "Battery 1"
            recv_level   = self.battery2_level
            recv_name    = "Battery 2"
        else:
            source_level = self.battery2_level
            source_name  = "Battery 2"
            recv_level   = self.battery1_level
            recv_name    = "Battery 1"

        if source_level < amount:
            return {"success": False,
                    "message": f"Insufficient charge in {source_name} "
                               f"({source_level}% available, {amount}% requested)"}

        if recv_level >= 100:
            return {"success": False, "message": f"{recv_name} is already full"}

        self.is_transferring    = True
        self.transfer_amount    = amount
        self.transfer_direction = direction

        t = threading.Thread(target=self._execute_transfer, args=(amount, direction))
        t.daemon = True
        t.start()

        return {"success": True,
                "message": f"Transferring {amount}% from {source_name} → {recv_name}"}

    # ─────────────────────────────────────────────────────────
    #  Transfer — internal execution
    # ─────────────────────────────────────────────────────────
    def _execute_transfer(self, amount: int, direction: str):
        fwd = direction == 'B1_TO_B2'
        relay_pin   = self.RELAY_FWD if fwd else self.RELAY_REV
        source_name = "Battery 1" if fwd else "Battery 2"
        recv_name   = "Battery 2" if fwd else "Battery 1"

        print(f"\n{'='*55}")
        print(f"🔋 Transfer: {source_name} → {recv_name}  |  Amount: {amount}%")
        print(f"{'='*55}")

        # Activate the correct relay
        if self.chip:
            try:
                GPIO.gpio_write(self.chip, relay_pin, 1)
                GPIO.gpio_write(self.chip, self.LED_TRANSFER, 1)
                print(f"✓ Relay {'FWD' if fwd else 'REV'} activated (GPIO {relay_pin})")
            except Exception as e:
                print(f"✗ Relay error: {e}")

        transfer_rate = 0.1   # seconds per 1 %
        transferred   = 0

        start_b1 = self.battery1_level
        start_b2 = self.battery2_level

        while (transferred < amount
               and self.battery1_level > 0
               and self.battery2_level < 100
               and self.battery1_level <= 100
               and self.battery2_level >= 0):

            time.sleep(transfer_rate)

            if fwd:
                self.battery1_level = max(0,   self.battery1_level - 1)
                self.battery2_level = min(100, self.battery2_level + 1)
            else:
                self.battery2_level = max(0,   self.battery2_level - 1)
                self.battery1_level = min(100, self.battery1_level + 1)

            transferred += 1

            progress = int((transferred / amount) * 20)
            bar = '█' * progress + '░' * (20 - progress)
            print(
                f"\r[{bar}] {transferred}% | "
                f"B1: {self.battery1_level}% | B2: {self.battery2_level}%",
                end='', flush=True
            )
            self.update_status_leds()

        print()   # newline after progress bar

        # Deactivate relay
        if self.chip:
            try:
                GPIO.gpio_write(self.chip, relay_pin, 0)
                GPIO.gpio_write(self.chip, self.LED_TRANSFER, 0)
                print("✓ Relay deactivated")
            except Exception as e:
                print(f"✗ Relay deactivation error: {e}")

        # Log
        transfer_log = {
            "timestamp":      time.strftime("%Y-%m-%d %H:%M:%S"),
            "direction":      direction,
            "source":         source_name,
            "receiver":       recv_name,
            "amount":         transferred,
            "battery1_start": start_b1,
            "battery1_final": self.battery1_level,
            "battery2_start": start_b2,
            "battery2_final": self.battery2_level,
        }
        self.transfer_history.append(transfer_log)
        if len(self.transfer_history) > 20:
            self.transfer_history = self.transfer_history[-20:]

        self.is_transferring = False
        print(f"✓ Transfer complete: {transferred}% transferred")
        print(f"  Battery 1: {start_b1}% → {self.battery1_level}%")
        print(f"  Battery 2: {start_b2}% → {self.battery2_level}%")
        print(f"{'='*55}\n")

    # ─────────────────────────────────────────────────────────
    #  Status / history / reset
    # ─────────────────────────────────────────────────────────
    def get_status(self) -> dict:
        self.update_battery_levels()

        relay_fwd_active = relay_rev_active = False
        if self.chip:
            try:
                relay_fwd_active = bool(GPIO.gpio_read(self.chip, self.RELAY_FWD))
                relay_rev_active = bool(GPIO.gpio_read(self.chip, self.RELAY_REV))
            except:
                pass

        return {
            "battery1":          self.battery1_level,
            "battery2":          self.battery2_level,
            "is_transferring":   self.is_transferring,
            "transfer_amount":   self.transfer_amount,
            "transfer_direction": self.transfer_direction,
            "relay_fwd_active":  relay_fwd_active,
            "relay_rev_active":  relay_rev_active,
            "gpio_enabled":      self.chip is not None,
        }

    def get_history(self) -> list:
        return self.transfer_history[-10:]

    def reset_batteries(self) -> dict:
        if self.is_transferring:
            return {"success": False, "message": "Cannot reset during transfer"}
        self.battery1_level = 80
        self.battery2_level = 20
        self.transfer_direction = 'B1_TO_B2'
        print("🔄 Batteries reset to default values")
        return {"success": True, "message": "Batteries reset successfully"}

    # ─────────────────────────────────────────────────────────
    #  Cleanup
    # ─────────────────────────────────────────────────────────
    def cleanup(self):
        print("\n🔧 Cleaning up GPIO...")
        if self.chip:
            try:
                for pin in (self.RELAY_FWD, self.RELAY_REV,
                            self.LED_TRANSFER, self.LED_BATTERY1, self.LED_BATTERY2):
                    GPIO.gpio_write(self.chip, pin, 0)

                for pin in (self.BATTERY1_PIN, self.BATTERY2_PIN,
                            self.RELAY_FWD, self.RELAY_REV,
                            self.LED_TRANSFER, self.LED_BATTERY1, self.LED_BATTERY2):
                    GPIO.gpio_free(self.chip, pin)

                GPIO.gpiochip_close(self.chip)
                print("✓ GPIO cleaned up successfully")
            except Exception as e:
                print(f"✗ Cleanup error: {e}")


# Singleton instance
monitor = BatteryMonitor()