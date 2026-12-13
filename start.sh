#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then echo 'Please install Node.js 22.5 or later.' >&2; exit 1; fi
if ! command -v npm >/dev/null 2>&1; then echo 'npm was not found.' >&2; exit 1; fi
if [ ! -d node_modules ]; then npm install; fi
if [ ! -f .env ] && [ -f .env.example ]; then cp .env.example .env; fi
npm run dev
