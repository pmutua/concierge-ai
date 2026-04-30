#!/usr/bin/env bash
# =============================================================================
# Inject Terraform outputs into wrangler.jsonc
# =============================================================================
# Reads `terraform output -json` and patches the placeholder IDs in
# packages/worker/wrangler.jsonc with real provisioned resource IDs.
#
# Usage:
#   cd infra && ./scripts/inject-tf-outputs.sh
#   # or from repo root:
#   bash infra/scripts/inject-tf-outputs.sh
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
INFRA_DIR="$(dirname "$SCRIPT_DIR")"
WRANGLER_FILE="$INFRA_DIR/../packages/worker/wrangler.jsonc"

if [ ! -f "$WRANGLER_FILE" ]; then
  echo "❌ wrangler.jsonc not found at $WRANGLER_FILE"
  exit 1
fi

echo "📦 Reading Terraform outputs..."
cd "$INFRA_DIR"

# Capture outputs as JSON
OUTPUTS=$(terraform output -json 2>/dev/null)
if [ -z "$OUTPUTS" ] || [ "$OUTPUTS" = "{}" ]; then
  echo "❌ No Terraform outputs found. Run 'terraform apply' first."
  exit 1
fi

# Extract values
D1_ID=$(echo "$OUTPUTS" | jq -r '.d1_database_id.value // empty')
KV_CACHE_ID=$(echo "$OUTPUTS" | jq -r '.kv_cache_id.value // empty')
KV_SESSION_ID=$(echo "$OUTPUTS" | jq -r '.kv_session_id.value // empty')
R2_BUCKET=$(echo "$OUTPUTS" | jq -r '.r2_bucket_name.value // empty')
QUEUE_WEBHOOK=$(echo "$OUTPUTS" | jq -r '.queue_webhook_name.value // empty')
QUEUE_ANALYTICS=$(echo "$OUTPUTS" | jq -r '.queue_analytics_name.value // empty')

echo "  D1 database_id : ${D1_ID:-NOT SET}"
echo "  CACHE_KV id    : ${KV_CACHE_ID:-NOT SET}"
echo "  SESSION_KV id  : ${KV_SESSION_ID:-NOT SET}"
echo "  R2 bucket_name : ${R2_BUCKET:-NOT SET}"
echo "  Webhook queue  : ${QUEUE_WEBHOOK:-NOT SET}"
echo "  Analytics queue: ${QUEUE_ANALYTICS:-NOT SET}"

# Patch wrangler.jsonc using sed (preserves comments/formatting)
echo ""
echo "🔧 Patching $WRANGLER_FILE..."

if [ -n "$D1_ID" ]; then
  sed -i.bak "s/\"database_id\": \"[^\"]*\"/\"database_id\": \"$D1_ID\"/" "$WRANGLER_FILE"
  echo "  ✅ D1 database_id updated"
fi

if [ -n "$KV_CACHE_ID" ]; then
  # Match the first KV id (CACHE_KV comes first in the file)
  sed -i.bak "0,/\"binding\": \"CACHE_KV\"/{/\"binding\": \"CACHE_KV\"/{n;s/\"id\": \"[^\"]*\"/\"id\": \"$KV_CACHE_ID\"/}}" "$WRANGLER_FILE"
  echo "  ✅ CACHE_KV id updated"
fi

if [ -n "$KV_SESSION_ID" ]; then
  sed -i.bak "0,/\"binding\": \"SESSION_KV\"/{/\"binding\": \"SESSION_KV\"/{n;s/\"id\": \"[^\"]*\"/\"id\": \"$KV_SESSION_ID\"/}}" "$WRANGLER_FILE"
  echo "  ✅ SESSION_KV id updated"
fi

if [ -n "$R2_BUCKET" ]; then
  sed -i.bak "s/\"bucket_name\": \"[^\"]*\"/\"bucket_name\": \"$R2_BUCKET\"/" "$WRANGLER_FILE"
  echo "  ✅ R2 bucket_name updated"
fi

if [ -n "$QUEUE_WEBHOOK" ]; then
  sed -i.bak "0,/\"binding\": \"WEBHOOK_QUEUE\"/{/\"binding\": \"WEBHOOK_QUEUE\"/{n;s/\"queue\": \"[^\"]*\"/\"queue\": \"$QUEUE_WEBHOOK\"/}}" "$WRANGLER_FILE"
  echo "  ✅ Webhook queue updated"
fi

if [ -n "$QUEUE_ANALYTICS" ]; then
  sed -i.bak "0,/\"binding\": \"ANALYTICS_QUEUE\"/{/\"binding\": \"ANALYTICS_QUEUE\"/{n;s/\"queue\": \"[^\"]*\"/\"queue\": \"$QUEUE_ANALYTICS\"/}}" "$WRANGLER_FILE"
  echo "  ✅ Analytics queue updated"
fi

# Cleanup sed backup files
rm -f "$WRANGLER_FILE.bak"

echo ""
echo "✅ Done! wrangler.jsonc updated with Terraform resource IDs."
echo "   Next: cd packages/worker && npx wrangler migrations apply && npx wrangler deploy"
