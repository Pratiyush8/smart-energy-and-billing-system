#!/usr/bin/env python3
from flask import Flask, jsonify, request
from flask_cors import CORS
from battery_monitor import monitor
import signal
import sys

app = Flask(__name__)
CORS(app)

def signal_handler(sig, frame):
    print('\n\n🛑 Shutting down server...')
    monitor.cleanup()
    sys.exit(0)

signal.signal(signal.SIGINT,  signal_handler)
signal.signal(signal.SIGTERM, signal_handler)


# ─────────────────────────────────────────────────────────────
#  Routes
# ─────────────────────────────────────────────────────────────

@app.route('/api/battery/status', methods=['GET'])
def get_status():
    """Get current battery status (now includes transfer_direction)"""
    try:
        return jsonify(monitor.get_status()), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/battery/transfer', methods=['POST'])
def start_transfer():
    """
    Start a bidirectional charge transfer.

    JSON body
    ---------
    {
      "amount"    : <int 1-100>,          -- % charge to move
      "direction" : "B1_TO_B2" | "B2_TO_B1"   -- optional, default B1_TO_B2
    }
    """
    try:
        data      = request.get_json() or {}
        amount    = data.get('amount', 0)
        direction = data.get('direction', 'B1_TO_B2')

        # ── Validate amount ──────────────────────────────────
        if not isinstance(amount, (int, float)) or amount <= 0 or amount > 100:
            return jsonify({"success": False,
                            "error": "Invalid amount. Must be between 1 and 100"}), 400

        # ── Validate direction ───────────────────────────────
        if direction not in ('B1_TO_B2', 'B2_TO_B1'):
            return jsonify({"success": False,
                            "error": "direction must be 'B1_TO_B2' or 'B2_TO_B1'"}), 400

        result = monitor.start_transfer(int(amount), direction)
        return jsonify(result), 200 if result['success'] else 400

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/battery/history', methods=['GET'])
def get_history():
    """Get transfer history (each entry now includes direction/source/receiver)"""
    try:
        return jsonify({"history": monitor.get_history()}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/battery/reset', methods=['POST'])
def reset_batteries():
    """Reset battery levels to defaults"""
    try:
        result = monitor.reset_batteries()
        return jsonify(result), 200 if result['success'] else 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({
        "status":       "healthy",
        "gpio_enabled": monitor.chip is not None,
        "service":      "Battery Monitor API — Bidirectional",
    }), 200


# ─────────────────────────────────────────────────────────────
#  Startup banner
# ─────────────────────────────────────────────────────────────
if __name__ == '__main__':
    print("\n" + "="*60)
    print("⚡ BATTERY CHARGE TRANSFER SYSTEM  (Bidirectional)")
    print("="*60)
    print("\n📡 Server Configuration:")
    print(f"  Host: 0.0.0.0")
    print(f"  Port: 5000")
    print(f"\n🔌 GPIO Pin Mapping:")
    print(f"  Battery 1 Input  : GPIO {monitor.BATTERY1_PIN}")
    print(f"  Battery 2 Input  : GPIO {monitor.BATTERY2_PIN}")
    print(f"  Relay FWD (B1→B2): GPIO {monitor.RELAY_FWD}")
    print(f"  Relay REV (B2→B1): GPIO {monitor.RELAY_REV}")
    print(f"  LED Transfer     : GPIO {monitor.LED_TRANSFER}")
    print(f"  LED Battery 1    : GPIO {monitor.LED_BATTERY1}")
    print(f"  LED Battery 2    : GPIO {monitor.LED_BATTERY2}")
    print(f"\n🌐 API Endpoints:")
    print(f"  GET  /api/battery/status   - Battery status + current direction")
    print(f"  POST /api/battery/transfer - Start transfer  (body: amount, direction)")
    print(f"  GET  /api/battery/history  - Transfer log    (includes direction field)")
    print(f"  POST /api/battery/reset    - Reset to defaults")
    print(f"  GET  /api/health           - Health check")
    print(f"\n📨 Transfer body example:")
    print(f'  {{ "amount": 20, "direction": "B2_TO_B1" }}')
    print("\n✓ Server is running...  Press Ctrl+C to stop")
    print("="*60 + "\n")

    app.run(host='0.0.0.0', port=5000, debug=False, threaded=True)