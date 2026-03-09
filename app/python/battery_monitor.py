#!/usr/bin/env python3
import lgpio as GPIO
import time
import json
import threading

class BatteryMonitor:
    def __init__(self):
        # GPIO Pin Configuration
        # Battery 1 (Source) - Analog reading via ADC or voltage divider
        self.BATTERY1_PIN = 17  # GPIO 17 for Battery 1 voltage reading
        
        # Battery 2 (Receiver) - Analog reading
        self.BATTERY2_PIN = 27  # GPIO 27 for Battery 2 voltage reading
        
        # Relay control for charge transfer
        self.RELAY_PIN = 22  # GPIO 22 to control relay/MOSFET
        
        # Status LEDs
        self.LED_TRANSFER = 23  # GPIO 23 - Transfer indicator
        self.LED_BATTERY1 = 24  # GPIO 24 - Battery 1 status
        self.LED_BATTERY2 = 25  # GPIO 25 - Battery 2 status
        
        # Battery data
        self.battery1_level = 80  # Initial values (will be read from GPIO)
        self.battery2_level = 20
        self.is_transferring = False
        self.transfer_amount = 0
        self.transfer_history = []
        
        # GPIO chip handle
        self.chip = None
        
        # Setup GPIO
        self.setup_gpio()
        
    def setup_gpio(self):
        """Initialize GPIO pins using lgpio"""
        try:
            # Open GPIO chip
            self.chip = GPIO.gpiochip_open(4)  # Raspberry Pi 5 uses gpiochip4
            
            # Set up input pins for battery monitoring
            GPIO.gpio_claim_input(self.chip, self.BATTERY1_PIN)
            GPIO.gpio_claim_input(self.chip, self.BATTERY2_PIN)
            
            # Set up output pins
            GPIO.gpio_claim_output(self.chip, self.RELAY_PIN)
            GPIO.gpio_claim_output(self.chip, self.LED_TRANSFER)
            GPIO.gpio_claim_output(self.chip, self.LED_BATTERY1)
            GPIO.gpio_claim_output(self.chip, self.LED_BATTERY2)
            
            # Initialize outputs to LOW
            GPIO.gpio_write(self.chip, self.RELAY_PIN, 0)
            GPIO.gpio_write(self.chip, self.LED_TRANSFER, 0)
            GPIO.gpio_write(self.chip, self.LED_BATTERY1, 0)
            GPIO.gpio_write(self.chip, self.LED_BATTERY2, 0)
            
            print("✓ GPIO initialized successfully (lgpio - Raspberry Pi 5)")
            print(f"  Chip: gpiochip4")
            print(f"  Battery 1 Pin: GPIO {self.BATTERY1_PIN}")
            print(f"  Battery 2 Pin: GPIO {self.BATTERY2_PIN}")
            print(f"  Relay Pin: GPIO {self.RELAY_PIN}")
            print(f"  LED Pins: GPIO {self.LED_TRANSFER}, {self.LED_BATTERY1}, {self.LED_BATTERY2}")
        except Exception as e:
            print(f"✗ GPIO initialization error: {e}")
            print("Running in simulation mode (no actual GPIO control)")
            self.chip = None
    
    def read_battery_voltage(self, pin):
        """
        Read battery voltage from GPIO pin
        This is a simulation - replace with actual ADC reading
        For real implementation, use MCP3008 ADC or similar
        """
        if self.chip:
            try:
                return GPIO.gpio_read(self.chip, pin)
            except:
                return 0
        return 0
    
    def update_battery_levels(self):
        """Read real battery levels from GPIO pins"""
        # This is where you'd read from actual ADC
        # For now, maintaining the software values
        # In production, replace with:
        # self.battery1_level = self.read_battery_from_adc(self.BATTERY1_PIN)
        # self.battery2_level = self.read_battery_from_adc(self.BATTERY2_PIN)
        
        # Update LED indicators based on battery levels
        self.update_status_leds()
    
    def update_status_leds(self):
        """Update LED status based on battery levels"""
        if not self.chip:
            return
            
        try:
            # Battery 1 LED
            if self.battery1_level > 50:
                GPIO.gpio_write(self.chip, self.LED_BATTERY1, 1)
            else:
                # Blink if low
                current = GPIO.gpio_read(self.chip, self.LED_BATTERY1)
                GPIO.gpio_write(self.chip, self.LED_BATTERY1, 1 - current)
            
            # Battery 2 LED
            if self.battery2_level > 50:
                GPIO.gpio_write(self.chip, self.LED_BATTERY2, 1)
            else:
                GPIO.gpio_write(self.chip, self.LED_BATTERY2, 0)
        except Exception as e:
            print(f"LED update error: {e}")
    
    def start_transfer(self, amount):
        """Start charge transfer from Battery 1 to Battery 2"""
        if self.is_transferring:
            return {"success": False, "message": "Transfer already in progress"}
        
        if self.battery1_level < amount:
            return {"success": False, "message": "Insufficient charge in Battery 1"}
        
        if self.battery2_level >= 100:
            return {"success": False, "message": "Battery 2 is already full"}
        
        self.is_transferring = True
        self.transfer_amount = amount
        
        # Start transfer in separate thread
        transfer_thread = threading.Thread(target=self._execute_transfer, args=(amount,))
        transfer_thread.daemon = True
        transfer_thread.start()
        
        return {"success": True, "message": f"Transferring {amount}% charge"}
    
    def _execute_transfer(self, amount):
        """Execute the actual charge transfer"""
        print(f"\n{'='*50}")
        print(f"🔋 Starting transfer of {amount}%")
        print(f"{'='*50}")
        
        # Turn on relay to connect batteries
        if self.chip:
            try:
                GPIO.gpio_write(self.chip, self.RELAY_PIN, 1)
                GPIO.gpio_write(self.chip, self.LED_TRANSFER, 1)
                print("✓ Relay activated")
            except Exception as e:
                print(f"✗ Relay error: {e}")
        
        # Calculate transfer rate (1% per 0.1 seconds for demo)
        transfer_rate = 0.1
        transferred = 0
        
        start_b1 = self.battery1_level
        start_b2 = self.battery2_level
        
        while transferred < amount and self.battery1_level > 0 and self.battery2_level < 100:
            time.sleep(transfer_rate)
            
            # Transfer 1% at a time
            self.battery1_level = max(0, self.battery1_level - 1)
            self.battery2_level = min(100, self.battery2_level + 1)
            transferred += 1
            
            # Progress bar
            progress = int((transferred / amount) * 20)
            bar = '█' * progress + '░' * (20 - progress)
            print(f"\r[{bar}] {transferred}% | B1: {self.battery1_level}% | B2: {self.battery2_level}%", end='', flush=True)
            
            self.update_status_leds()
        
        print()  # New line after progress
        
        # Turn off relay
        if self.chip:
            try:
                GPIO.gpio_write(self.chip, self.RELAY_PIN, 0)
                GPIO.gpio_write(self.chip, self.LED_TRANSFER, 0)
                print("✓ Relay deactivated")
            except Exception as e:
                print(f"✗ Relay deactivation error: {e}")
        
        # Log transfer
        transfer_log = {
            "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
            "amount": transferred,
            "battery1_start": start_b1,
            "battery1_final": self.battery1_level,
            "battery2_start": start_b2,
            "battery2_final": self.battery2_level
        }
        self.transfer_history.append(transfer_log)
        
        # Keep only last 20 transfers
        if len(self.transfer_history) > 20:
            self.transfer_history = self.transfer_history[-20:]
        
        self.is_transferring = False
        print(f"✓ Transfer complete: {transferred}% transferred")
        print(f"  Battery 1: {start_b1}% → {self.battery1_level}%")
        print(f"  Battery 2: {start_b2}% → {self.battery2_level}%")
        print(f"{'='*50}\n")
    
    def get_status(self):
        """Get current battery status"""
        self.update_battery_levels()
        
        relay_active = False
        if self.chip:
            try:
                relay_active = bool(GPIO.gpio_read(self.chip, self.RELAY_PIN))
            except:
                pass
        
        return {
            "battery1": self.battery1_level,
            "battery2": self.battery2_level,
            "is_transferring": self.is_transferring,
            "transfer_amount": self.transfer_amount,
            "relay_active": relay_active,
            "gpio_enabled": self.chip is not None
        }
    
    def get_history(self):
        """Get transfer history"""
        return self.transfer_history[-10:]  # Last 10 transfers
    
    def reset_batteries(self):
        """Reset battery levels to default"""
        if self.is_transferring:
            return {"success": False, "message": "Cannot reset during transfer"}
        
        self.battery1_level = 80
        self.battery2_level = 20
        print("🔄 Batteries reset to default values")
        return {"success": True, "message": "Batteries reset successfully"}
    
    def cleanup(self):
        """Cleanup GPIO on exit"""
        print("\n🔧 Cleaning up GPIO...")
        if self.chip:
            try:
                # Turn off all outputs
                GPIO.gpio_write(self.chip, self.RELAY_PIN, 0)
                GPIO.gpio_write(self.chip, self.LED_TRANSFER, 0)
                GPIO.gpio_write(self.chip, self.LED_BATTERY1, 0)
                GPIO.gpio_write(self.chip, self.LED_BATTERY2, 0)
                
                # Free GPIO pins
                GPIO.gpio_free(self.chip, self.BATTERY1_PIN)
                GPIO.gpio_free(self.chip, self.BATTERY2_PIN)
                GPIO.gpio_free(self.chip, self.RELAY_PIN)
                GPIO.gpio_free(self.chip, self.LED_TRANSFER)
                GPIO.gpio_free(self.chip, self.LED_BATTERY1)
                GPIO.gpio_free(self.chip, self.LED_BATTERY2)
                
                # Close chip
                GPIO.gpiochip_close(self.chip)
                print("✓ GPIO cleaned up successfully")
            except Exception as e:
                print(f"✗ Cleanup error: {e}")

# Singleton instance
monitor = BatteryMonitor()
