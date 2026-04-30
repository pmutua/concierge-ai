#!/usr/bin/env bash
# =============================================================================
# Seed Wrangler Secrets — Concierge AI Worker
# =============================================================================
# Interactively sets all required secrets for the worker deployment.
# Run once before first deploy, or when rotating credentials.
#
# Usage:
#   bash infra/scripts/seed-secrets.sh
#   bash infra/scripts/seed-secrets.sh --env production
# =============================================================================

set -euo pipefail

ENV_FLAG="${1:-}"

echo "🔐 Concierge AI — Secret Seeding"
echo "================================="
echo ""
echo "This will set all required secrets via 'wrangler secret put'."
echo "You'll be prompted for each value (input is hidden)."
echo ""

if [ -n "$ENV_FLAG" ]; then
  echo "Environment: $ENV_FLAG"
  echo ""
fi

SECRETS=(
  "WHATSAPP_VERIFY_TOKEN|WhatsApp webhook verification token"
  "WHATSAPP_API_TOKEN|WhatsApp Cloud API access token"
  "CF_ACCESS_TEAM_DOMAIN|Cloudflare Access team domain (e.g. myteam.cloudflareaccess.com)"
  "CF_ACCESS_AUD|Cloudflare Access application audience tag"
  "CONCIERGE_INTERNAL_SECRET|Internal agent-to-agent auth secret"
  "LANGOPAY_A2A_SECRET|LangoPay A2A authentication secret"
  "DARAJA_CONSUMER_KEY|Safaricom Daraja API consumer key"
  "DARAJA_CONSUMER_SECRET|Safaricom Daraja API consumer secret"
  "DARAJA_SHORTCODE|M-Pesa paybill/till shortcode"
  "DARAJA_PASSKEY|M-Pesa online passkey"
  "DARAJA_CALLBACK_URL|Daraja STK callback URL (your worker URL + /daraja/callback)"
  "DARAJA_CALLBACK_SECRET|HMAC secret for verifying Daraja callbacks"
  "TELEGRAM_BOT_TOKEN|Telegram Bot API token from @BotFather"
  "PAYSTACK_SECRET_KEY|Paystack secret key (sk_test_... or sk_live_...)"
)

SUCCESS=0
SKIPPED=0

for entry in "${SECRETS[@]}"; do
  NAME="${entry%%|*}"
  DESC="${entry##*|}"

  echo ""
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo "  $NAME"
  echo "  $DESC"
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo -n "  Enter value (or press Enter to skip): "
  read -rs VALUE </dev/tty
  echo ""

  if [ -z "$VALUE" ]; then
    echo "  ⏭️  Skipped"
    SKIPPED=$((SKIPPED + 1))
    continue
  fi

  if [ -n "$ENV_FLAG" ]; then
    echo "$VALUE" | npx wrangler secret put "$NAME" $ENV_FLAG --pipe 2>/dev/null
  else
    echo "$VALUE" | npx wrangler secret put "$NAME" --pipe 2>/dev/null
  fi

  echo "  ✅ Set"
  SUCCESS=$((SUCCESS + 1))
done

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Done! Set: $SUCCESS | Skipped: $SKIPPED"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "Next steps:"
echo "  cd packages/worker && npx wrangler deploy ${ENV_FLAG}"
