#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

cd "$SCRIPT_DIR"

git pull --ff-only
docker compose build
docker compose up -d postgres backend
sleep 10
docker compose exec -T backend npm run prisma:migrate:deploy
docker compose up -d
