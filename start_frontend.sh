#!/bin/bash
cd "$(dirname "$0")/client"
exec npx ng serve --port 3004 --host 0.0.0.0
