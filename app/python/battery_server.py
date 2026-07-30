#!/usr/bin/env python3
"""
Battery Monitor Flask Server - Provides REST API for battery control
"""
from flask import Flask, jsonify, request
from flask_cors import CORS
from battery_monitor import BatteryMonitor
import signal
import sys
import argparse
import logging

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Global monitor instance
monitor = None

def create_app(config=None):
    """Create and configure the Flask application"""
    app = Flask(__name__)
    CORS(app)
    
    # Global monitor instance
    global monitor
    monitor = BatteryMonitor(config)
    
    # Register signal handlers
    signal.signal(signal.SIGINT, signal_handler)
    signal.signal(signal.SIGTERM, signal_handler)
    
    # ─────────────────────────────────────────────────────────
    #  Routes
    # ─────────────────────────────────────────────────────────
    
    @app.route('/api/battery/status', methods=['GET'])
    def get_status():
        """Get current battery status"""
        try:
            return jsonify(monitor.get_status()), 200
        except Exception as e:
            logger.error(f"Status error: {e}")
            return jsonify({"error": str(e)}), 500

    @app.route('/api/battery/transfer', methods=['POST'])
    def start_transfer():
        """
        Start a charge transfer
        
        JSON Body:
        {
            "amount": 20,           # Percentage to transfer
            "direction": "B1_TO_B2" # or "B2_TO_B1"
        }
        """
        try:
            data = request.get_json() or {}
            amount = data.get('amount')
            direction = data.get('direction', 'B1_TO_B2')
            
            # Validate amount
            if amount is None:
                return jsonify({
                    "success": False,
                    "error": "Missing 'amount' field"
                }), 400
                
            if not isinstance(amount, (int, float)):
                return jsonify({
                    "success": False,
                    "error": "Amount must be a number"
                }), 400
                
            if amount <= 0 or amount > 100:
                return jsonify({
                    "success": False,
                    "error": "Amount must be between 1 and 100"
                }), 400
            
            # Validate direction
            if direction not in ('B1_TO_B2', 'B2_TO_B1'):
                return jsonify({
                    "success": False,
                    "error": "Direction must be 'B1_TO_B2' or 'B2_TO_B1'"
                }), 400
            
            # Start transfer
            result = monitor.start_transfer(int(amount), direction)
            
            if result['success']:
                return jsonify(result), 200
            else:
                return jsonify(result), 400
                
        except Exception as e:
            logger.error(f"Transfer error: {e}")
            return jsonify({"error": str(e)}), 500

    @app.route('/api/battery/history', methods=['GET'])
    def get_history():
        """Get transfer history"""
        try:
            limit = request.args.get('limit', 10, type=int)
            history = monitor.get_history(limit)
            return jsonify({
                "history": history,
                "count": len(history)
            }), 200
        except Exception as e:
            logger.error(f"History error: {e}")
            return jsonify({"error": str(e)}), 500

    @app.route('/api/battery/reset', methods=['POST'])
    def reset_batteries():
        """Reset battery levels to defaults"""
        try:
            result = monitor.reset_batteries()
            if result['success']:
                return jsonify(result), 200
            else:
                return jsonify(result), 400
        except Exception as e:
            logger.error(f"Reset error: {e}")
            return jsonify({"error": str(e)}), 500

    @app.route('/api/battery/config', methods=['GET'])
    def get_config():
        """Get current configuration"""
        try:
            return jsonify({
                "gpio_enabled": monitor._gpio_enabled,
                "seconds_per_percent": monitor.effective_seconds_per_percent,
                "max_percent_per_hour": monitor.MAX_PERCENT_PER_HOUR,
                "min_transfer_time": monitor.MIN_TRANSFER_TIME,
                "gpio_pins": {
                    "BATTERY1_PIN": monitor.BATTERY1_PIN,
                    "BATTERY2_PIN": monitor.BATTERY2_PIN,
                    "RELAY_FWD": monitor.RELAY_FWD,
                    "RELAY_REV": monitor.RELAY_REV,
                    "LED_TRANSFER": monitor.LED_TRANSFER,
                    "LED_BATTERY1": monitor.LED_BATTERY1,
                    "LED_BATTERY2": monitor.LED_BATTERY2
                }
            }), 200
        except Exception as e:
            logger.error(f"Config error: {e}")
            return jsonify({"error": str(e)}), 500

    @app.route('/api/health', methods=['GET'])
    def health_check():
        """Health check endpoint"""
        return jsonify({
            "status": "healthy",
            "gpio_enabled": monitor._gpio_enabled if monitor else False,
            "service": "Battery Monitor API",
            "version": "2.0"
        }), 200

    return app

def signal_handler(sig, frame):
    """Handle shutdown signals"""
    print('\n\n🛑 Shutting down server...')
    if monitor:
        monitor.cleanup()
    sys.exit(0)

def main():
    """Main entry point"""
    parser = argparse.ArgumentParser(description='Battery Monitor Server')
    parser.add_argument('--host', default='0.0.0.0',
                       help='Host to bind to (default: 0.0.0.0)')
    parser.add_argument('--port', type=int, default=5000,
                       help='Port to bind to (default: 5000)')
    parser.add_argument('--debug', action='store_true',
                       help='Enable debug mode')
    parser.add_argument('--config', type=str,
                       help='JSON config file path')
    
    args = parser.parse_args()
    
    # Load config if provided
    config = None
    if args.config:
        try:
            import json
            with open(args.config, 'r') as f:
                config = json.load(f)
            logger.info(f"Loaded config from {args.config}")
        except Exception as e:
            logger.error(f"Failed to load config: {e}")
    
    # Create Flask app
    app = create_app(config)
    
    # Print startup banner
    print_banner(monitor, args)
    
    # Start server
    app.run(
        host=args.host,
        port=args.port,
        debug=args.debug,
        threaded=True,
        use_reloader=False  # Disable reloader to prevent double initialization
    )

def print_banner(monitor, args):
    """Print startup banner"""
    print("\n" + "="*60)
    print("⚡ BATTERY CHARGE TRANSFER SYSTEM")
    print("="*60)
    print(f"\n📡 Server Configuration:")
    print(f"  Host: {args.host}")
    print(f"  Port: {args.port}")
    print(f"  Debug: {args.debug}")
    
    if monitor:
        print(f"\n🔌 GPIO Configuration:")
        print(f"  GPIO Enabled: {'✓' if monitor._gpio_enabled else '✗'}")
        print(f"  Battery 1 Input: GPIO {monitor.BATTERY1_PIN}")
        print(f"  Battery 2 Input: GPIO {monitor.BATTERY2_PIN}")
        print(f"  Relay FWD: GPIO {monitor.RELAY_FWD}")
        print(f"  Relay REV: GPIO {monitor.RELAY_REV}")
        
        print(f"\n⚡ Charging Parameters:")
        print(f"  Seconds per 1%: {monitor.effective_seconds_per_percent:.1f}s")
        print(f"  Max % per hour: {monitor.MAX_PERCENT_PER_HOUR}%")
    
    print(f"\n🌐 API Endpoints:")
    print(f"  GET  /api/battery/status   - Battery status")
    print(f"  POST /api/battery/transfer - Start transfer")
    print(f"  GET  /api/battery/history  - Transfer history")
    print(f"  POST /api/battery/reset    - Reset to defaults")
    print(f"  GET  /api/battery/config   - Configuration")
    print(f"  GET  /api/health           - Health check")
    
    print(f"\n📨 Transfer Body Example:")
    print(f'  {{ "amount": 20, "direction": "B1_TO_B2" }}')
    print(f'  {{ "amount": 15, "direction": "B2_TO_B1" }}')
    
    print("\n✓ Server is running... Press Ctrl+C to stop")
    print("="*60 + "\n")

if __name__ == '__main__':
    main()