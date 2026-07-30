#!/usr/bin/env python3
"""
Battery Monitor Module - Handles all battery operations and GPIO control
"""
import time
import threading
import json

class BatteryMonitor:
    def __init__(self, config=None):
        """
        Initialize the Battery Monitor
        
        Args:
            config (dict): Optional configuration overrides
        """
        # Default configuration
        self.config = {
            # GPIO Pin Configuration
            'BATTERY1_PIN': 17,
            'BATTERY2_PIN': 27,
            'RELAY_FWD': 22,
            'RELAY_REV': 26,
            'LED_TRANSFER': 23,
            'LED_BATTERY1': 24,
            'LED_BATTERY2': 25,
            
            # Charging parameters
            'SECONDS_PER_PERCENT': 60,  # 1 minute per 1%
            'MIN_TRANSFER_TIME': 10,    # Minimum 10 seconds
            'MAX_PERCENT_PER_HOUR': 60,  # Max 60% per hour
            'UPDATE_INTERVAL': 0.1,      # Status update interval

            # Battery health (SOH) parameters
            # A transfer of `amount` percentage points stresses BOTH the
            # discharging battery and the charging battery equally — so the
            # same formula applies whether the transfer is B1->B2 or
            # B2->B1, with no direction-specific branching needed.
            'SOH_FADE_PER_FULL_CYCLE': 0.05,  # % SOH lost per 100%-equivalent cycle
        }
        
        # Override with user config if provided
        if config:
            self.config.update(config)
        
        # Extract config values for easy access
        self.BATTERY1_PIN = self.config['BATTERY1_PIN']
        self.BATTERY2_PIN = self.config['BATTERY2_PIN']
        self.RELAY_FWD = self.config['RELAY_FWD']
        self.RELAY_REV = self.config['RELAY_REV']
        self.LED_TRANSFER = self.config['LED_TRANSFER']
        self.LED_BATTERY1 = self.config['LED_BATTERY1']
        self.LED_BATTERY2 = self.config['LED_BATTERY2']
        self.SECONDS_PER_PERCENT = self.config['SECONDS_PER_PERCENT']
        self.MIN_TRANSFER_TIME = self.config['MIN_TRANSFER_TIME']
        self.MAX_PERCENT_PER_HOUR = self.config['MAX_PERCENT_PER_HOUR']
        self.UPDATE_INTERVAL = self.config['UPDATE_INTERVAL']
        self.SOH_FADE_PER_FULL_CYCLE = self.config['SOH_FADE_PER_FULL_CYCLE']

        # Battery state
        # SOC (State of Charge) — battery1_level/battery2_level, 0-100%
        self.battery1_level = 80
        self.battery2_level = 20
        # SOH (State of Health) — capacity remaining vs. rated-new, 0-100%.
        # Degrades gradually from cycling; does NOT reset with reset_batteries(),
        # since it represents accumulated wear rather than current charge.
        self.battery1_soh = 100.0
        self.battery2_soh = 100.0
        self.is_transferring = False
        self.transfer_amount = 0
        self.transfer_direction = 'B1_TO_B2'
        self.transfer_history = []
        
        # Calculate effective charging rate
        self.effective_seconds_per_percent = max(
            self.SECONDS_PER_PERCENT,
            3600 / self.MAX_PERCENT_PER_HOUR
        )
        
        # GPIO state
        self.chip = None
        self.GPIO = None
        self.setup_gpio()
        
        # Callback functions for status updates
        self.status_callbacks = []
        
        print("🔋 Battery Monitor initialized")
        print(f"   Charging rate: {self.effective_seconds_per_percent:.1f}s per 1%")
        print(f"   Max transfer: {self.MAX_PERCENT_PER_HOUR}% per hour")

    # ─────────────────────────────────────────────────────────
    #  GPIO Setup
    # ─────────────────────────────────────────────────────────
    def setup_gpio(self):
        """Initialize GPIO pins using lgpio"""
        try:
            import lgpio as GPIO
            self.GPIO = GPIO
            self.chip = GPIO.gpiochip_open(4)

            # Claim input pins
            GPIO.gpio_claim_input(self.chip, self.BATTERY1_PIN)
            GPIO.gpio_claim_input(self.chip, self.BATTERY2_PIN)

            # Claim output pins
            GPIO.gpio_claim_output(self.chip, self.RELAY_FWD)
            GPIO.gpio_claim_output(self.chip, self.RELAY_REV)
            GPIO.gpio_claim_output(self.chip, self.LED_TRANSFER)
            GPIO.gpio_claim_output(self.chip, self.LED_BATTERY1)
            GPIO.gpio_claim_output(self.chip, self.LED_BATTERY2)

            # Initialize all outputs to 0
            for pin in (self.RELAY_FWD, self.RELAY_REV,
                        self.LED_TRANSFER, self.LED_BATTERY1, self.LED_BATTERY2):
                GPIO.gpio_write(self.chip, pin, 0)

            print("✓ GPIO initialized successfully (lgpio)")
            self._gpio_enabled = True
            return True
            
        except ImportError:
            print("⚠️  lgpio not installed - running in simulation mode")
            self._gpio_enabled = False
            return False
        except Exception as e:
            print(f"✗ GPIO initialization error: {e}")
            print("Running in simulation mode")
            self._gpio_enabled = False
            return False

    # ─────────────────────────────────────────────────────────
    #  GPIO Helpers
    # ─────────────────────────────────────────────────────────
    def _gpio_write(self, pin, value):
        """Safe GPIO write"""
        if self._gpio_enabled and self.GPIO and self.chip:
            try:
                self.GPIO.gpio_write(self.chip, pin, value)
                return True
            except Exception:
                pass
        return False

    def _gpio_read(self, pin):
        """Safe GPIO read"""
        if self._gpio_enabled and self.GPIO and self.chip:
            try:
                return self.GPIO.gpio_read(self.chip, pin)
            except Exception:
                pass
        return 0

    def read_battery_voltage(self, pin):
        """Read voltage from a battery pin"""
        return self._gpio_read(pin)

    # ─────────────────────────────────────────────────────────
    #  Status Management
    # ─────────────────────────────────────────────────────────
    def update_status_leds(self):
        """Update LED status based on battery levels"""
        if self._gpio_enabled:
            self._gpio_write(self.LED_BATTERY1, 
                           1 if self.battery1_level > 50 else 0)
            self._gpio_write(self.LED_BATTERY2, 
                           1 if self.battery2_level > 50 else 0)

    def register_callback(self, callback):
        """Register a callback for status updates"""
        if callback not in self.status_callbacks:
            self.status_callbacks.append(callback)

    def _notify_callbacks(self):
        """Notify all registered callbacks of status change"""
        status = self.get_status()
        for callback in self.status_callbacks:
            try:
                callback(status)
            except Exception as e:
                print(f"⚠️  Callback error: {e}")

    # ─────────────────────────────────────────────────────────
    #  Transfer Logic
    # ─────────────────────────────────────────────────────────
    def start_transfer(self, amount: int, direction: str = 'B1_TO_B2') -> dict:
        """
        Start a bidirectional charge transfer with realistic timing.
        
        Args:
            amount (int): Percentage points to transfer (1-100)
            direction (str): 'B1_TO_B2' or 'B2_TO_B1'
        
        Returns:
            dict: Result with success status and details
        """
        # Validation
        if self.is_transferring:
            return {"success": False, "message": "Transfer already in progress"}

        if direction not in ('B1_TO_B2', 'B2_TO_B1'):
            return {"success": False, "message": f"Unknown direction: {direction}"}

        if not isinstance(amount, int) or amount <= 0 or amount > 100:
            return {"success": False, "message": "Amount must be between 1 and 100"}

        # Determine source and receiver
        if direction == 'B1_TO_B2':
            source_level = self.battery1_level
            source_name = "Battery 1"
            recv_level = self.battery2_level
            recv_name = "Battery 2"
        else:
            source_level = self.battery2_level
            source_name = "Battery 2"
            recv_level = self.battery1_level
            recv_name = "Battery 1"

        # Check if source has enough charge
        if source_level < amount:
            return {"success": False,
                    "message": f"Insufficient charge in {source_name} "
                               f"({source_level}% available, {amount}% requested)"}

        # Check if receiver has capacity
        if recv_level >= 100:
            return {"success": False, "message": f"{recv_name} is already full"}

        # Start transfer
        self.is_transferring = True
        self.transfer_amount = amount
        self.transfer_direction = direction

        # Start transfer thread
        t = threading.Thread(target=self._execute_transfer, args=(amount, direction))
        t.daemon = True
        t.start()

        # Calculate estimated time
        estimated_seconds = self._calculate_transfer_time(amount)
        
        return {
            "success": True,
            "message": f"Transferring {amount}% from {source_name} → {recv_name}",
            "estimated_time_seconds": estimated_seconds,
            "estimated_time_minutes": round(estimated_seconds / 60, 1),
            "estimated_completion": time.strftime("%H:%M:%S", 
                time.localtime(time.time() + estimated_seconds))
        }

    def _calculate_transfer_time(self, amount: int) -> float:
        """Calculate realistic transfer time based on amount."""
        base_time = amount * self.effective_seconds_per_percent
        overhead = 2.0  # 2 seconds overhead
        total_time = max(base_time + overhead, self.MIN_TRANSFER_TIME)
        return total_time

    def _execute_transfer(self, amount: int, direction: str):
        """Execute the actual transfer with realistic timing"""
        fwd = direction == 'B1_TO_B2'
        relay_pin = self.RELAY_FWD if fwd else self.RELAY_REV
        source_name = "Battery 1" if fwd else "Battery 2"
        recv_name = "Battery 2" if fwd else "Battery 1"

        print(f"\n{'='*55}")
        print(f"🔋 Transfer: {source_name} → {recv_name}  |  Amount: {amount}%")
        print(f"{'='*55}")

        # Activate relay
        self._gpio_write(relay_pin, 1)
        self._gpio_write(self.LED_TRANSFER, 1)
        print(f"✓ Relay {'FWD' if fwd else 'REV'} activated")

        # Calculate timing
        total_time = self._calculate_transfer_time(amount)
        start_time = time.time()
        transferred = 0
        time_per_percent = total_time / amount

        start_b1 = self.battery1_level
        start_b2 = self.battery2_level

        print(f"⏱️  Estimated time: {total_time:.1f}s ({total_time/60:.1f}m)")
        print(f"📊 Transfer rate: {amount/total_time:.3f}% per second\n")

        # Execute transfer
        while transferred < amount:
            current_time = time.time()
            elapsed = current_time - start_time
            
            # Calculate expected progress
            expected_percent = min(elapsed / time_per_percent, amount)
            
            # Update if we've progressed enough
            if expected_percent - transferred >= 0.1:
                to_transfer = int(expected_percent - transferred)
                
                if to_transfer > 0:
                    # Update battery levels
                    if fwd:
                        self.battery1_level = max(0, self.battery1_level - to_transfer)
                        self.battery2_level = min(100, self.battery2_level + to_transfer)
                    else:
                        self.battery2_level = max(0, self.battery2_level - to_transfer)
                        self.battery1_level = min(100, self.battery1_level + to_transfer)
                    
                    transferred += to_transfer
                    
                    # Update display
                    progress = int((transferred / amount) * 20)
                    bar = '█' * progress + '░' * (20 - progress)
                    remaining = max(0, total_time - elapsed)
                    
                    print(
                        f"\r[{bar}] {transferred}% | "
                        f"B1: {self.battery1_level}% | B2: {self.battery2_level}% | "
                        f"⏱️  {remaining/60:.1f}m remaining",
                        end='', flush=True
                    )
                    
                    # Update LEDs and notify callbacks
                    self.update_status_leds()
                    self._notify_callbacks()
            
            # Safety check - prevent infinite loop
            if elapsed > total_time * 1.5:
                print(f"\n⚠️  Transfer timeout, completing...")
                break
            
            time.sleep(self.UPDATE_INTERVAL)

        # Complete any remaining transfer
        if transferred < amount:
            remaining = amount - transferred
            if fwd:
                self.battery1_level = max(0, self.battery1_level - remaining)
                self.battery2_level = min(100, self.battery2_level + remaining)
            else:
                self.battery2_level = max(0, self.battery2_level - remaining)
                self.battery1_level = min(100, self.battery1_level + remaining)
            transferred = amount

        print()  # New line after progress bar

        # Deactivate relay
        self._gpio_write(relay_pin, 0)
        self._gpio_write(self.LED_TRANSFER, 0)
        print("✓ Relay deactivated")

        # Apply battery wear (SOH) for the completed transfer
        self._apply_soh_wear(transferred)

        # Log transfer
        actual_time = time.time() - start_time
        self._log_transfer(direction, source_name, recv_name, transferred,
                          start_b1, start_b2, actual_time)

        self.is_transferring = False
        self._notify_callbacks()

        print(f"\n✅ Transfer complete!")
        print(f"   ⏱️  Actual time: {actual_time:.1f}s ({actual_time/60:.1f}m)")
        print(f"   Battery 1: {start_b1}% → {self.battery1_level}%  (SOH {self.battery1_soh}%)")
        print(f"   Battery 2: {start_b2}% → {self.battery2_level}%  (SOH {self.battery2_soh}%)")
        print(f"{'='*55}\n")

    def _apply_soh_wear(self, amount: int):
        """
        Apply battery wear (SOH degradation) for a completed transfer of
        `amount` percentage points. Both the discharging battery (source)
        and the charging battery (receiver) take equal wear — so this needs
        no direction branching and is identical for B1->B2 and B2->B1.
        """
        cycle_fraction = amount / 100.0
        soh_loss = cycle_fraction * self.SOH_FADE_PER_FULL_CYCLE
        self.battery1_soh = round(max(0.0, self.battery1_soh - soh_loss), 4)
        self.battery2_soh = round(max(0.0, self.battery2_soh - soh_loss), 4)

    def _log_transfer(self, direction, source, receiver, amount,
                     start_b1, start_b2, actual_time):
        """Log a completed transfer"""
        log_entry = {
            "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
            "direction": direction,
            "source": source,
            "receiver": receiver,
            "amount": amount,
            "battery1_start": start_b1,
            "battery1_final": self.battery1_level,
            "battery1_soh": self.battery1_soh,
            "battery2_start": start_b2,
            "battery2_final": self.battery2_level,
            "battery2_soh": self.battery2_soh,
            "actual_time_seconds": round(actual_time, 1),
            "actual_time_minutes": round(actual_time / 60, 1),
            "rate_percent_per_second": round(amount / actual_time, 3)
        }
        self.transfer_history.append(log_entry)
        
        # Keep only last 20 entries
        if len(self.transfer_history) > 20:
            self.transfer_history = self.transfer_history[-20:]

    # ─────────────────────────────────────────────────────────
    #  Status Methods
    # ─────────────────────────────────────────────────────────
    def get_status(self) -> dict:
        """Get current battery status"""
        self.update_status_leds()

        relay_fwd_active = bool(self._gpio_read(self.RELAY_FWD))
        relay_rev_active = bool(self._gpio_read(self.RELAY_REV))

        return {
            "battery1": self.battery1_level,   # = soc1, kept for backward compatibility
            "battery2": self.battery2_level,   # = soc2, kept for backward compatibility
            "soc1": self.battery1_level,
            "soc2": self.battery2_level,
            "soh1": self.battery1_soh,
            "soh2": self.battery2_soh,
            "is_transferring": self.is_transferring,
            "transfer_amount": self.transfer_amount,
            "transfer_direction": self.transfer_direction,
            "relay_fwd_active": relay_fwd_active,
            "relay_rev_active": relay_rev_active,
            "gpio_enabled": self._gpio_enabled,
            "charging_config": {
                "seconds_per_percent": self.effective_seconds_per_percent,
                "max_percent_per_hour": self.MAX_PERCENT_PER_HOUR
            }
        }

    def get_history(self, limit=10) -> list:
        """Get transfer history"""
        return self.transfer_history[-limit:]

    def reset_batteries(self) -> dict:
        """Reset battery levels to defaults"""
        if self.is_transferring:
            return {"success": False, "message": "Cannot reset during transfer"}
        
        self.battery1_level = 80
        self.battery2_level = 20
        self.transfer_direction = 'B1_TO_B2'
        # SOH is intentionally left untouched — it represents accumulated
        # wear, not current charge, so it shouldn't bounce back on reset.
        self._notify_callbacks()

        print("🔄 Batteries reset to default values")
        return {"success": True, "message": "Batteries reset successfully"}

    # ─────────────────────────────────────────────────────────
    #  Cleanup
    # ─────────────────────────────────────────────────────────
    def cleanup(self):
        """Clean up GPIO resources"""
        print("\n🔧 Cleaning up GPIO...")
        if self._gpio_enabled and self.GPIO and self.chip:
            try:
                # Turn off all outputs
                for pin in (self.RELAY_FWD, self.RELAY_REV,
                            self.LED_TRANSFER, self.LED_BATTERY1, self.LED_BATTERY2):
                    self.GPIO.gpio_write(self.chip, pin, 0)

                # Free all pins
                for pin in (self.BATTERY1_PIN, self.BATTERY2_PIN,
                            self.RELAY_FWD, self.RELAY_REV,
                            self.LED_TRANSFER, self.LED_BATTERY1, self.LED_BATTERY2):
                    self.GPIO.gpio_free(self.chip, pin)

                self.GPIO.gpiochip_close(self.chip)
                print("✓ GPIO cleaned up successfully")
            except Exception as e:
                print(f"✗ Cleanup error: {e}")