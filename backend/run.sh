#!/bin/bash

export FLASK_APP=app.py
export FLASK_ENV=development
export FLASK_PORT=8006

echo "Starting Legal Bill Verification System Backend..."
echo "Port: 8006"
echo "CORS Origin: http://localhost:3006"

python3 -m flask run --host=0.0.0.0 --port=8006 --debug
