#!/usr/bin/env bash
set -euo pipefail
node --import ./.github/oauth/offline.mjs --test .github/monitor/*.test.mjs .github/oauth/*test.mjs .github/products/*.test.mjs .github/export/*.test.mjs .github/quality/*.test.mjs
python3 -B .github/quality/test_report.py
