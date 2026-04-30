#!/bin/bash
# Codex sandbox bootstrap — runs ONCE when environment is created.
# Internet is available during setup but DISABLED during task execution.
# All dependencies must be installed here.

set -euo pipefail

echo "=== Concierge AI — Codex Sandbox Setup ==="

# Install all workspace dependencies (worker + ui + admin)
npm ci

# Verify TypeScript compiler is available
npx tsc --version

# Verify Vitest is available for running tests
npx vitest --version

# Pre-compile TypeScript to warm caches (speeds up later typechecks)
npm run typecheck --workspace=@concierge/worker 2>/dev/null || true
npm run typecheck --workspace=@concierge/ui 2>/dev/null || true

echo "=== Setup complete ==="
echo ""
echo "Verification commands (run after EVERY change):"
echo "  npm run typecheck --workspace=@concierge/worker"
echo "  npm run typecheck --workspace=@concierge/ui"
echo "  npm test --workspace=@concierge/worker"
