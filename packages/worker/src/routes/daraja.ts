import { Hono } from "hono";
import type { Env } from "../shared/types/index";
import { log, generateEntityId } from "../shared/utils/index";
import { secureCompare } from "../shared/utils/crypto";

const daraja = new Hono<{ Bindings: Env }>();

// ---------------------------------------------------------------------------
// Daraja Callback Signature Verification
// ---------------------------------------------------------------------------

async function verifyDarajaSignature(
  body: string,
  signature: string | undefined,
  env: Env,
): Promise<boolean> {
  // Daraja sends an HMAC signature in the X-Callback-Signature header
  // when configured. Accept without verification if no passkey is set
  // (sandbox mode).
  if (!signature) return true; // Sandbox: no signature header sent
  if (!env.DARAJA_PASSKEY) return true;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.DARAJA_PASSKEY),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const expected = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(body),
  );

  const expectedHex = Array.from(new Uint8Array(expected))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return secureCompare(expectedHex, signature);
}

// ---------------------------------------------------------------------------
// Callback Handler
// ---------------------------------------------------------------------------

daraja.post("/callback", async (c) => {
  const rawBody = await c.req.text();
  const callbackSignature = c.req.header("X-Callback-Signature");

  // Signature verification
  const signatureValid = await verifyDarajaSignature(rawBody, callbackSignature, c.env);
  if (!signatureValid) {
    log("warn", "Daraja callback signature verification failed");
    // Return 200 to prevent Daraja retries but do not process
    return c.json({ ok: true });
  }

  const payload = JSON.parse(rawBody) as Record<string, unknown>;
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
    "SELECT id, intent_id, tenant_id, status FROM payment_transactions WHERE provider_txn_id = ? LIMIT 1",
  )
    .bind(checkoutRequestId)
    .first<{ id: string; intent_id: string; tenant_id: string; status: string }>();

  if (!transaction) {
    log("warn", "Daraja callback missing transaction", { checkoutRequestId });
    return c.json({ ok: true });
  }

  // Idempotency guard — if already in a terminal state, skip processing
  if (transaction.status === "completed" || transaction.status === "failed") {
    log("info", "Daraja callback already processed (idempotent)", {
      checkoutRequestId,
      existingStatus: transaction.status,
    });
    return c.json({ ok: true });
  }

  const status = resultCode === 0 ? "completed" : "failed";

  // Atomic batch: update transaction + intent together to prevent inconsistent state
  await c.env.PLATFORM_DB.batch([
    c.env.PLATFORM_DB.prepare(
      "UPDATE payment_transactions SET status = ?, raw_payload = ?, updated_at = datetime('now') WHERE id = ?",
    ).bind(status, JSON.stringify(payload), transaction.id),
    c.env.PLATFORM_DB.prepare(
      "UPDATE payment_intents SET status = ?, updated_at = datetime('now') WHERE id = ?",
    ).bind(status, transaction.intent_id),
  ]);

  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO payment_events (id, intent_id, transaction_id, tenant_id, event_type, status, message, metadata)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      generateEntityId("pay_evt"),
      transaction.intent_id,
      transaction.id,
      transaction.tenant_id,
      "daraja_callback",
      status,
      resultDesc,
      JSON.stringify({ resultCode, checkoutRequestId }),
    )
    .run();

  // Write audit_log so event-bridge/SSE picks up the payment event
  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
     VALUES (?, ?, 'system', 'daraja', ?, 'payment', ?, ?)`,
  )
    .bind(
      generateEntityId("aud"),
      transaction.tenant_id,
      status === "completed" ? "payment_completed" : "payment_failed",
      transaction.intent_id,
      JSON.stringify({ transactionId: transaction.id, checkoutRequestId }),
    )
    .run();

  // Resume linked workflow if payment was for a workflow step
  if (status === "completed") {
    const workflow = await c.env.PLATFORM_DB.prepare(
      "SELECT id, tenant_id FROM active_workflows WHERE payment_intent_id = ? AND tenant_id = ? LIMIT 1",
    )
      .bind(transaction.intent_id, transaction.tenant_id)
      .first<{ id: string; tenant_id: string }>();

    if (workflow) {
      const doId = c.env.WORKFLOW_SUB_AGENT.idFromName(`${workflow.tenant_id}:${workflow.id}`);
      const stub = c.env.WORKFLOW_SUB_AGENT.get(doId);
      await stub.fetch(new Request("https://do/execute", {
        method: "POST",
        body: JSON.stringify({
          workflowId: workflow.id,
          instruction: "Payment confirmed. Continue the booking workflow.",
          subscriberProfile: { phone: "system" },
          context: { tenantId: workflow.tenant_id, paymentStatus: "completed" },
        }),
      }));
    }
  }

  return c.json({ ok: true });
});

export { daraja };
