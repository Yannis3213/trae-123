#!/bin/bash
cd "$(dirname "$0")/backend" && python -c "from init_db import init_database; init_database()"
