# Phase 2 Release Runbook

Purpose: operational cutover for the completed Phase 2 payment scope (Daraja advanced ops, scheduled and recurring execution, Paystack subscription billing, and webhook reconciliation).

## 1. Preconditions

- Cloudflare resources are provisioned and IDs are populated in [packages/worker/wrangler.jsonc](../packages/worker/wrangler.jsonc).
- `LANGOPAY_A2A_SECRET` is available for MCP-authenticated smoke tests.
- Paystack and Daraja sandbox or production credentials are available.

## 2. Required Worker Secrets

Set these before remote migration and deployment.

### Baseline

- `WHATSAPP_VERIFY_TOKEN`
- `WHATSAPP_API_TOKEN`
- `CF_ACCESS_TEAM_DOMAIN`
- `CF_ACCESS_AUD`
- `KYNES_INTERNAL_SECRET`
- `LANGOPAY_A2A_SECRET`
- `DARAJA_CONSUMER_KEY`
- `DARAJA_CONSUMER_SECRET`
- `DARAJA_SHORTCODE`
- `DARAJA_PASSKEY`
- `DARAJA_CALLBACK_URL`

### Phase 2 additions

- `DARAJA_INITIATOR_NAME`
- `DARAJA_SECURITY_CREDENTIAL`
- `DARAJA_RESULT_URL`
- `DARAJA_TIMEOUT_URL`
- `DARAJA_B2C_COMMAND_ID`
- `DARAJA_BILL_MANAGER_ENDPOINT`
- `DARAJA_IDENTIFIER_TYPE`
- `PAYSTACK_SECRET_KEY`
- `PAYSTACK_WEBHOOK_SECRET`

## 3. Preflight Validation

From monorepo root:

```bash
npm run phase2:preflight
```

This runs worker typecheck and tests.

## 4. Apply Remote D1 Migrations

From monorepo root:

```bash
npm run db:migrate:remote
```

Migration order is pinned in [packages/worker/package.json](../packages/worker/package.json):

1. `0001_initial_schema.sql`
2. `0002_payments_schema.sql`
3. `0003_security_hardening.sql`
4. `0004_scheduled_payments.sql`
5. `0005_paystack_billing.sql`

## 5. Deploy Worker

```bash
npm run worker:deploy
```

## 6. Health and Route Smoke Tests

Assume `BASE_URL` points to deployed worker.

### Health

```bash
curl -s "$BASE_URL/health"
```

Expected: JSON with `status: ok`.

### MCP discovery

```bash
curl -s "$BASE_URL/mcp"
```

Expected tools include:

- `b2c_disburse`
- `reverse_transaction`
- `send_invoice`
- `schedule_payment`
- `create_subscription`
- `pause_subscription`
- `resume_subscription`
- `cancel_subscription`

### MCP authenticated call template

Use a valid bearer token signed with `LANGOPAY_A2A_SECRET`.

```bash
curl -s -X POST "$BASE_URL/mcp" \
  -H "Authorization: Bearer $A2A_JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "check_balance",
    "args": {
      "tenantId": "tenant_demo",
      "source": "provider"
    }
  }'
```

### Paystack webhook signature verification

Compute HMAC-SHA512 over raw body using `PAYSTACK_WEBHOOK_SECRET`, then post:

```bash
curl -s -X POST "$BASE_URL/webhooks/paystack" \
  -H "x-paystack-signature: <sha512_hex>" \
  -H "Content-Type: application/json" \
  -d '{"event":"subscription.create","data":{"subscription_code":"SUB_demo","id":"evt_demo"}}'
```

Expected:

- Valid signature and first delivery: `{ "ok": true }`
- Valid signature and duplicate delivery: `{ "ok": true, "status": "duplicate_ignored" }`
- Invalid signature: 401

## 7. Post-Deploy Verification

- Confirm `billing_subscriptions` status transitions on Paystack events.
- Confirm `billing_events` append-only event rows are present.
- Confirm scheduled payments are enqueued and recurring rows are rescheduled.
- Monitor worker logs for 15 minutes and ensure no auth or signature failure spikes.

## 8. Rollback Guidance

- Re-deploy previous worker build.
- Keep migration history intact (no destructive rollback SQL in production).
- Disable new MCP tools at caller layer if emergency containment is needed.
