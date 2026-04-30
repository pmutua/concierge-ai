// =============================================================================
// Concierge AI — Receipt Generator
// =============================================================================
// Generates payment receipts after confirmed M-Pesa or bank transactions.
// Receipts are stored in R2 and sent to the customer via their channel.
//
// Receipt format: HTML-based (rendered as text for channels, stored as HTML in R2)
// Storage: R2 at tenants/{tenantId}/receipts/{year}/{month}/{receiptId}.html
// =============================================================================

import type { Env } from "../shared/types";
import { log, generateEntityId } from "../shared/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ReceiptRequest {
  tenantId: string;
  subscriberId: string;
  intentId?: string;
  amount: number;
  currency?: string;
  payerName: string;
  payerPhone: string;
  description: string;
  transactionRef: string;
  businessName: string;
  businessLogo?: string;
  channel?: "whatsapp" | "telegram" | "email" | "web";
}

export interface ReceiptResult {
  ok: boolean;
  receiptId: string;
  receiptNumber: string;
  r2Key: string;
  channelMessage?: ChannelReceiptMessage;
  error?: string;
}

interface ChannelReceiptMessage {
  channel: string;
  text: string;
  replyMarkup?: unknown;
  protectContent?: boolean;
}

// ---------------------------------------------------------------------------
// Generator
// ---------------------------------------------------------------------------

export async function generateReceipt(
  req: ReceiptRequest,
  env: Env,
): Promise<ReceiptResult> {
  const receiptId = generateEntityId("rcpt");
  const receiptNumber = generateReceiptNumber(req.tenantId);
  const now = new Date();
  const year = now.getFullYear().toString();
  const month = (now.getMonth() + 1).toString().padStart(2, "0");
  const r2Key = `tenants/${req.tenantId}/receipts/${year}/${month}/${receiptId}.html`;
  const currency = req.currency ?? "KES";

  // Generate receipt HTML
  const html = buildReceiptHtml({
    receiptNumber,
    businessName: req.businessName,
    businessLogo: req.businessLogo,
    payerName: req.payerName,
    payerPhone: maskPhone(req.payerPhone),
    amount: req.amount,
    currency,
    description: req.description,
    transactionRef: req.transactionRef,
    date: now.toISOString(),
    dateFormatted: formatDateEAT(now),
  });

  try {
    // Store in R2
    await env.PLATFORM_R2.put(r2Key, html, {
      httpMetadata: { contentType: "text/html" },
      customMetadata: {
        tenantId: req.tenantId,
        receiptNumber,
        amount: req.amount.toString(),
        currency,
      },
    });

    // Record in D1
    await env.PLATFORM_DB.prepare(
      `INSERT INTO receipts (id, tenant_id, subscriber_id, intent_id, receipt_number, amount, currency, payer_name, payer_phone, description, transaction_ref, r2_key, channel_sent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        receiptId,
        req.tenantId,
        req.subscriberId,
        req.intentId ?? null,
        receiptNumber,
        req.amount,
        currency,
        req.payerName,
        req.payerPhone,
        req.description,
        req.transactionRef,
        r2Key,
        JSON.stringify(req.channel ? [req.channel] : []),
      )
      .run();

    // Audit log
    await env.PLATFORM_DB.prepare(
      `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
       VALUES (?, ?, 'system', 'receipt-gen', 'receipt_generated', 'receipt', ?, ?)`,
    )
      .bind(
        generateEntityId("aud"),
        req.tenantId,
        receiptId,
        JSON.stringify({ receiptNumber, amount: req.amount, currency }),
      )
      .run();

    const channelMessage = req.channel
      ? formatReceiptForChannel(req.channel, receiptNumber, req.amount, currency, req.payerName, req.transactionRef, receiptId)
      : undefined;

    return {
      ok: true,
      receiptId,
      receiptNumber,
      r2Key,
      channelMessage,
    };
  } catch (err) {
    log("error", "Receipt generation failed", { error: String(err), tenantId: req.tenantId });
    return {
      ok: false,
      receiptId,
      receiptNumber,
      r2Key,
      error: String(err),
    };
  }
}

/**
 * Retrieve a receipt by ID.
 */
export async function getReceipt(
  tenantId: string,
  receiptId: string,
  env: Env,
): Promise<{ receipt: Record<string, unknown>; html: string } | null> {
  const row = await env.PLATFORM_DB.prepare(
    "SELECT * FROM receipts WHERE id = ? AND tenant_id = ?",
  )
    .bind(receiptId, tenantId)
    .first();

  if (!row) return null;

  const r2Key = row.r2_key as string;
  const obj = await env.PLATFORM_R2.get(r2Key);
  const html = obj ? await obj.text() : "";

  return { receipt: row as Record<string, unknown>, html };
}

// ---------------------------------------------------------------------------
// Receipt Number Generator
// ---------------------------------------------------------------------------

function generateReceiptNumber(tenantId: string): string {
  const prefix = tenantId.slice(0, 6).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}

// ---------------------------------------------------------------------------
// HTML Receipt Builder
// ---------------------------------------------------------------------------

interface ReceiptData {
  receiptNumber: string;
  businessName: string;
  businessLogo?: string;
  payerName: string;
  payerPhone: string;
  amount: number;
  currency: string;
  description: string;
  transactionRef: string;
  date: string;
  dateFormatted: string;
}

function buildReceiptHtml(data: ReceiptData): string {
  const formattedAmount = formatKES(data.amount, data.currency);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Receipt ${data.receiptNumber}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; max-width: 480px; margin: 40px auto; padding: 20px; color: #1a1a1a; }
    .header { text-align: center; border-bottom: 2px solid #16a34a; padding-bottom: 16px; margin-bottom: 24px; }
    .header h1 { font-size: 20px; margin: 0 0 4px; }
    .header .receipt-no { font-size: 13px; color: #666; }
    .status { background: #dcfce7; color: #166534; padding: 8px 16px; border-radius: 8px; text-align: center; font-weight: 600; margin-bottom: 24px; }
    .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #f0f0f0; }
    .row .label { color: #666; font-size: 14px; }
    .row .value { font-weight: 500; font-size: 14px; }
    .amount-row .value { font-size: 24px; font-weight: 700; color: #16a34a; }
    .footer { text-align: center; margin-top: 32px; font-size: 12px; color: #999; }
    .footer p { margin: 4px 0; }
  </style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(data.businessName)}</h1>
    <div class="receipt-no">Receipt #${escapeHtml(data.receiptNumber)}</div>
  </div>
  <div class="status">✅ Payment Confirmed</div>
  <div class="row amount-row">
    <span class="label">Amount</span>
    <span class="value">${escapeHtml(formattedAmount)}</span>
  </div>
  <div class="row">
    <span class="label">Date</span>
    <span class="value">${escapeHtml(data.dateFormatted)}</span>
  </div>
  <div class="row">
    <span class="label">Paid By</span>
    <span class="value">${escapeHtml(data.payerName)}</span>
  </div>
  <div class="row">
    <span class="label">Phone</span>
    <span class="value">${escapeHtml(data.payerPhone)}</span>
  </div>
  <div class="row">
    <span class="label">Description</span>
    <span class="value">${escapeHtml(data.description)}</span>
  </div>
  <div class="row">
    <span class="label">Transaction Ref</span>
    <span class="value">${escapeHtml(data.transactionRef)}</span>
  </div>
  <div class="footer">
    <p>This is an automatically generated receipt.</p>
    <p>Powered by Concierge AI</p>
  </div>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Channel Formatting
// ---------------------------------------------------------------------------

function formatReceiptForChannel(
  channel: string,
  receiptNumber: string,
  amount: number,
  currency: string,
  payerName: string,
  transactionRef: string,
  receiptId: string,
): ChannelReceiptMessage {
  const formatted = formatKES(amount, currency);

  if (channel === "telegram") {
    return {
      channel: "telegram",
      text: [
        "🧾 <b>Payment Receipt</b>",
        "",
        `<b>Receipt:</b> ${receiptNumber}`,
        `<b>Amount:</b> ${formatted}`,
        `<b>Paid by:</b> ${payerName}`,
        `<b>Ref:</b> ${transactionRef}`,
        "",
        "Asante sana! ✅",
      ].join("\n"),
      protectContent: true,
      replyMarkup: {
        inline_keyboard: [
          [{ text: "📄 View Full Receipt", callback_data: `view_receipt_${receiptId}` }],
        ],
      },
    };
  }

  if (channel === "whatsapp") {
    return {
      channel: "whatsapp",
      text: [
        "🧾 *Payment Receipt*",
        "",
        `*Receipt:* ${receiptNumber}`,
        `*Amount:* ${formatted}`,
        `*Paid by:* ${payerName}`,
        `*Ref:* ${transactionRef}`,
        "",
        "Asante sana! ✅",
      ].join("\n"),
      protectContent: true,
    };
  }

  return {
    channel,
    text: `Receipt ${receiptNumber} — ${formatted} from ${payerName} (Ref: ${transactionRef})`,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatKES(amount: number, currency: string): string {
  return `${currency} ${amount.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDateEAT(date: Date): string {
  return date.toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function maskPhone(phone: string): string {
  if (phone.length <= 6) return "***";
  return phone.slice(0, 4) + "****" + phone.slice(-2);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
