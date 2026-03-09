#!/usr/bin/env python3
from flask import Flask, jsonify, request
from flask_cors import CORS
from battery_monitor import monitor
import signal
import sys

app = Flask(__name__)
CORS(app)  # Enable CORS for Next.js

def signal_handler(sig, frame):
    """Handle shutdown gracefully"""
    print('\n\n🛑 Shutting down server...')
    monitor.cleanup()
    sys.exit(0)

signal.signal(signal.SIGINT, signal_handler)
signal.signal(signal.SIGTERM, signal_handler)

@app.route('/api/battery/status', methods=['GET'])
def get_status():
    """Get current battery status"""
    try:
        status = monitor.get_status()
        return jsonify(status), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/battery/transfer', methods=['POST'])
def start_transfer():
    """Start charge transfer"""
    try:
        data = request.get_json()
        amount = data.get('amount', 0)
        
        if amount <= 0 or amount > 100:
            return jsonify({"error": "Invalid amount. Must be between 1-100"}), 400
        
        result = monitor.start_transfer(amount)
        return jsonify(result), 200 if result['success'] else 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/battery/history', methods=['GET'])
def get_history():
    """Get transfer history"""
    try:
        history = monitor.get_history()
        return jsonify({"history": history}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/battery/reset', methods=['POST'])
def reset_batteries():
    """Reset battery levels (for testing)"""
    try:
        result = monitor.reset_batteries()
        return jsonify(result), 200 if result['success'] else 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        "status": "healthy",
        "gpio_enabled": monitor.chip is not None,
        "service": "Battery Monitor API"
    }), 200

if __name__ == '__main__':
    print("\n" + "="*60)
    print("⚡ BATTERY CHARGE TRANSFER SYSTEM")
    print("="*60)
    print("\n📡 Server Configuration:")
    print(f"  Host: 0.0.0.0")
    print(f"  Port: 5000")
    print(f"  GPIO Chip: gpiochip4 (Raspberry Pi 5)")
    print(f"\n🔌 GPIO Pin Mapping:")
    print(f"  Battery 1 Input:  GPIO {monitor.BATTERY1_PIN}")
    print(f"  Battery 2 Input:  GPIO {monitor.BATTERY2_PIN}")
    print(f"  Relay Control:    GPIO {monitor.RELAY_PIN}")
    print(f"  LED Transfer:     GPIO {monitor.LED_TRANSFER}")
    print(f"  LED Battery 1:    GPIO {monitor.LED_BATTERY1}")
    print(f"  LED Battery 2:    GPIO {monitor.LED_BATTERY2}")
    print(f"\n🌐 API Endpoints:")
    print(f"  GET  /api/battery/status   - Get battery status")
    print(f"  POST /api/battery/transfer - Start charge transfer")
    print(f"  GET  /api/battery/history  - Get transfer history")
    print(f"  POST /api/battery/reset    - Reset battery levels")
    print(f"  GET  /api/health           - Health check")
    print("\n✓ Server is running...")
    print("  Press Ctrl+C to stop\n")
    print("="*60 + "\n")
    
    app.run(host='0.0.0.0', port=5000, debug=False, threaded=True)
