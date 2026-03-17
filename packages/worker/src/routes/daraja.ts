import { Hono } from "hono";
import type { Env } from "../shared/types/index";
import { log } from "../shared/utils/index";

const daraja = new Hono<{ Bindings: Env }>();

daraja.post("/callback", async (c) => {
  const payload = (await c.req.json()) as Record<string, unknown>;
  const callback = (payload as { Body?: { stkCallback?: Record<string, unknown> } }).Body?.stkCallback as
    | Record<string, unknown>
    | undefined;

  if (!callback) {
    return c.json({ ok: false, error: "Missing callback payload" }, 400);
  }

  const checkoutRequestId = String(callback.CheckoutRequestID ?? "");
  const resultCode = Number(callback.ResultCode ?? 1);
  const resultDesc = String(callback.ResultDesc ?? "Unknown");

  if (!checkoutRequestId) {
    return c.json({ ok: false, error: "Missing CheckoutRequestID" }, 400);
  }

  const transaction = await c.env.PLATFORM_DB.prepare(
    "SELECT id, intent_id, tenant_id FROM payment_transactions WHERE provider_txn_id = ? LIMIT 1",
  )
    .bind(checkoutRequestId)
    .first<{ id: string; intent_id: string; tenant_id: string }>();

  if (!transaction) {
    log("warn", "Daraja callback missing transaction", { checkoutRequestId });
    return c.json({ ok: true });
  }

  const status = resultCode === 0 ? "completed" : "failed";

  await c.env.PLATFORM_DB.prepare(
    "UPDATE payment_transactions SET status = ?, raw_payload = ?, updated_at = datetime('now') WHERE id = ?",
  )
    .bind(status, JSON.stringify(payload), transaction.id)
    .run();

  await c.env.PLATFORM_DB.prepare(
    "UPDATE payment_intents SET status = ?, updated_at = datetime('now') WHERE id = ?",
  )
    .bind(status, transaction.intent_id)
    .run();

  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO payment_events (id, intent_id, transaction_id, tenant_id, event_type, status, message, metadata)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      `pay_evt_${crypto.randomUUID().slice(0, 12)}`,
      transaction.intent_id,
      transaction.id,
      transaction.tenant_id,
      "daraja_callback",
      status,
      resultDesc,
      JSON.stringify({ resultCode }),
    )
    .run();

  return c.json({ ok: true });
});

export { daraja };
