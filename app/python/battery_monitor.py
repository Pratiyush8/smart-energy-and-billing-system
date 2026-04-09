#!/usr/bin/env python3
import time
import threading

class BatteryMonitor:
    def __init__(self):
        # Battery levels (simulation)
        self.battery1_level = 80.0
        self.battery2_level = 20.0

        # DAB parameters
        self.phase_shift = 0      # 0–90 degrees
        self.power_level = 0      # %
        self.direction = "forward"  # forward / reverse
        self.is_running = False

        # History
        self.history = []

    # ==============================
    # START DAB
    # ==============================
    def start_dab(self, power, direction="forward"):
        if self.is_running:
            return {"success": False, "message": "DAB already running"}

        if power < 1 or power > 100:
            return {"success": False, "message": "Power must be 1–100%"}

        self.power_level = power
        self.direction = direction
        self.phase_shift = (power / 100.0) * 90.0
        self.is_running = True

        threading.Thread(target=self._run_dab, daemon=True).start()

        return {
            "success": True,
            "power": power,
            "phase_shift": round(self.phase_shift, 2),
            "direction": direction
        }

    # ==============================
    # STOP DAB
    # ==============================
    def stop_dab(self):
        self.is_running = False
        return {"success": True, "message": "DAB stopped"}

    # ==============================
    # MAIN DAB LOOP
    # ==============================
    def _run_dab(self):
        print("\n⚡ DAB STARTED")
        print(f"Power: {self.power_level}% | Phase: {self.phase_shift:.2f}° | Dir: {self.direction}")

        while self.is_running:
            time.sleep(0.1)

            # Normalize phase shift
            transfer_factor = self.phase_shift / 90.0
            delta = transfer_factor * 0.5  # speed

            if self.direction == "forward":
                if self.battery1_level > 0 and self.battery2_level < 100:
                    self.battery1_level -= delta
                    self.battery2_level += delta

            else:  # reverse
                if self.battery2_level > 0 and self.battery1_level < 100:
                    self.battery2_level -= delta
                    self.battery1_level += delta

            # Clamp values
            self.battery1_level = max(0, min(100, self.battery1_level))
            self.battery2_level = max(0, min(100, self.battery2_level))

            print(f"B1: {self.battery1_level:.2f}% | B2: {self.battery2_level:.2f}%", end="\r")

        print("\n🛑 DAB STOPPED")

    # ==============================
    # STATUS
    # ==============================
    def get_status(self):
        return {
            "battery1": round(self.battery1_level, 2),
            "battery2": round(self.battery2_level, 2),
            "running": self.is_running,
            "power": self.power_level,
            "phase_shift": round(self.phase_shift, 2),
            "direction": self.direction
        }

    # ==============================
    # RESET
    # ==============================
    def reset(self):
        self.battery1_level = 80
        self.battery2_level = 20
        self.is_running = False
        return {"success": True}
        

# Singleton
monitor = BatteryMonitor()