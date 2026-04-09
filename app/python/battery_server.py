#!/usr/bin/env python3
from flask import Flask, jsonify, request
from flask_cors import CORS
from battery_monitor import monitor

app = Flask(__name__)
CORS(app)

# ==============================
# START DAB
# ==============================
@app.route('/api/dab/start', methods=['POST'])
def start_dab():
    data = request.get_json()

    power = data.get('power', 50)
    direction = data.get('direction', 'forward')

    result = monitor.start_dab(power, direction)
    return jsonify(result)

# ==============================
# STOP DAB
# ==============================
@app.route('/api/dab/stop', methods=['POST'])
def stop_dab():
    return jsonify(monitor.stop_dab())

# ==============================
# STATUS
# ==============================
@app.route('/api/status', methods=['GET'])
def status():
    return jsonify(monitor.get_status())

# ==============================
# RESET
# ==============================
@app.route('/api/reset', methods=['POST'])
def reset():
    return jsonify(monitor.reset())

# ==============================
# HEALTH
# ==============================
@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({"status": "OK"})

# ==============================
if __name__ == '__main__':
    print("\n⚡ DAB BACKEND RUNNING")
    print("http://localhost:5000\n")

    app.run(host='0.0.0.0', port=5000, debug=True)