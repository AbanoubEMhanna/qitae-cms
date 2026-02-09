#!/usr/bin/env bash
# ──────────────────────────────────────────────────────
# Runs e2e tests with isolated Docker services.
# Usage: npm run test:e2e
# ──────────────────────────────────────────────────────
set -e

COMPOSE_FILE="docker-compose.test.yml"

echo "Starting test services..."
docker compose -f "$COMPOSE_FILE" up -d --wait

echo "Running e2e tests..."
DB_HOST=localhost \
DB_PORT=5433 \
DB_USERNAME=postgres \
DB_PASSWORD=postgres \
DB_NAME=qitae_test \
REDIS_HOST=localhost \
REDIS_PORT=6380 \
NODE_ENV=test \
npx jest --config ./test/jest-e2e.json --verbose --forceExit "$@"
TEST_EXIT=$?

echo "Tearing down test services..."
docker compose -f "$COMPOSE_FILE" down -v --remove-orphans 2>/dev/null

exit $TEST_EXIT
