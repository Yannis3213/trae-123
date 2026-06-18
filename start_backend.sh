#!/bin/bash
cd "$(dirname "$0")/server"
exec python3 -u run.py
