// =============================================================================
// Concierge AI — M-Pesa Payment Status Tracker
// =============================================================================
// Tracks M-Pesa payment status with automatic polling and retries.
// Uses DarajaClient.stkQuery() for STK Push results, and
// DarajaClient.queryTransactionStatus() for general transaction lookups.
//
// Flow:
//   1. Caller provides checkoutRequestId or transactionId
//   2. Tracker polls Daraja with configurable retries
//   3. Returns human-readable status + structured result
//   4. Optionally formats for WhatsApp/Telegram delivery
// =============================================================================

import type { Env } from "../shared/types";
import { log, generateEntityId } from "../shared/utils";
import { DarajaClient } from "../langopay/daraja-client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PaymentTrackRequest {
  tenantId: string;
  subscriberId?: string;
  checkoutRequestId?: string;
  transactionCode?: string; // e.g. "RGH4X2YZ10"
  maxRetries?: number;
  channel?: "whatsapp" | "telegram" | "sms" | "web";
}

export interface PaymentTrackResult {
  ok: boolean;
  status: "completed" | "pending" | "failed" | "not_found" | "error";
  transactionCode?: string;
  amount?: number;
  resultDescription?: string;
  humanMessage: string;
  retriesUsed: number;
  channelPayload?: ChannelPayload;
}

interface ChannelPayload {
  channel: string;
  text: string;
  replyMarkup?: unknown;
  protectContent?: boolean;
}

// ---------------------------------------------------------------------------
// Tracker
// ---------------------------------------------------------------------------

const DEFAULT_MAX_RETRIES = 3;
const RETRY_DELAY_MS = 10_000; // 10 seconds between retries

export async function trackPaymentStatus(
  req: PaymentTrackRequest,
  env: Env,
): Promise<PaymentTrackResult> {
  const daraja = new DarajaClient();
  const maxRetries = req.maxRetries ?? DEFAULT_MAX_RETRIES;
  let retriesUsed = 0;

  // Track via STK Query (CheckoutRequestID from STK Push)
  if (req.checkoutRequestId) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      retriesUsed = attempt;

      const queryResult = await daraja.stkQuery(req.checkoutRequestId, env);

      if (!queryResult.ok) {
        log("warn", "M-Pesa STK query failed", {
          checkoutRequestId: req.checkoutRequestId,
          attempt,
          error: queryResult.error,
        });

        if (attempt < maxRetries) {
          await delay(RETRY_DELAY_MS);
          continue;
        }

        return buildResult("error", retriesUsed, req.channel, {
          humanMessage: "Hatukuweza kuangalia hali ya malipo. Tafadhali jaribu tena baadaye.",
          humanMessageEn: "We couldn't check the payment status. Please try again later.",
          error: queryResult.error,
        });
      }

      if (!queryResult.resolved) {
        if (attempt < maxRetries) {
          await delay(RETRY_DELAY_MS);
          continue;
        }

        return buildResult("pending", retriesUsed, req.channel, {
          humanMessage: "Malipo yako bado yanashughulikiwa. Tutakujulisha yakikamilika.",
          humanMessageEn: "Your payment is still being processed. We'll notify you when it completes.",
        });
      }

      // ResultCode 0 = success, anything else = failure
      if (queryResult.resultCode === 0) {
        // Log successful payment tracking
        await logPaymentTrack(env, req.tenantId, req.checkoutRequestId, "completed");

        return buildResult("completed", retriesUsed, req.channel, {
          humanMessage: `Malipo yamekamilika! ${queryResult.resultDesc ?? ""}`.trim(),
          humanMessageEn: `Payment completed successfully! ${queryResult.resultDesc ?? ""}`.trim(),
          resultDescription: queryResult.resultDesc,
        });
      }

      // Payment failed (user cancelled, insufficient funds, etc.)
      const failReason = mapDarajaResultCode(queryResult.resultCode ?? -1);
      await logPaymentTrack(env, req.tenantId, req.checkoutRequestId, "failed");

      return buildResult("failed", retriesUsed, req.channel, {
        humanMessage: failReason.sw,
        humanMessageEn: failReason.en,
        resultDescription: queryResult.resultDesc,
      });
    }
  }

  // Track via Transaction Code (general Daraja transaction status)
  if (req.transactionCode) {
    const statusResult = await daraja.queryTransactionStatus(
      { tenantId: req.tenantId, transactionId: req.transactionCode },
      env,
    );

    if (!statusResult.ok) {
      return buildResult("error", 0, req.channel, {
        humanMessage: `Hatukupata malipo ya ${req.transactionCode}. Tafadhali hakikisha nambari ni sahihi.`,
        humanMessageEn: `We couldn't find payment ${req.transactionCode}. Please verify the code is correct.`,
        error: statusResult.error,
      });
    }

    return buildResult("completed", 0, req.channel, {
      humanMessage: `Malipo ${req.transactionCode} yamepatikana. Hali: ${statusResult.status ?? "pending"}`,
      humanMessageEn: `Payment ${req.transactionCode} found. Status: ${statusResult.status ?? "pending"}`,
      transactionCode: req.transactionCode,
    });
  }

  return buildResult("error", 0, req.channel, {
    humanMessage: "Tafadhali tuma nambari ya malipo (transaction code) ili tuangalie hali yake.",
    humanMessageEn: "Please provide a transaction code so we can check its status.",
  });
}

// ---------------------------------------------------------------------------
// Daraja Result Code Mapping
// ---------------------------------------------------------------------------

interface ResultCodeMessage {
  en: string;
  sw: string;
}

function mapDarajaResultCode(code: number): ResultCodeMessage {
  switch (code) {
    case 1032:
      return {
        en: "Payment was cancelled by the user.",
        sw: "Malipo yamefutwa na mtumiaji.",
      };
    case 1037:
      return {
        en: "STK Push request timed out. The user didn't enter their PIN.",
        sw: "Ombi la malipo limeisha muda. Tafadhali jaribu tena.",
      };
    case 1:
      return {
        en: "Insufficient funds in the M-Pesa account.",
        sw: "Salio la M-Pesa haitoshi kwa malipo haya.",
      };
    case 2001:
      return {
        en: "The wrong PIN was entered.",
        sw: "PIN ulioingizwa si sahihi. Tafadhali jaribu tena.",
      };
    default:
      return {
        en: `Payment failed (code: ${code}). Please try again or contact support.`,
        sw: `Malipo yameshindikana (code: ${code}). Tafadhali jaribu tena.`,
      };
  }
}

// ---------------------------------------------------------------------------
// Channel-specific message formatting
// ---------------------------------------------------------------------------

function buildResult(
  status: PaymentTrackResult["status"],
  retriesUsed: number,
  channel?: string,
  opts?: {
    humanMessage?: string;
    humanMessageEn?: string;
    resultDescription?: string;
    transactionCode?: string;
    error?: string;
  },
): PaymentTrackResult {
  const humanMessage = opts?.humanMessageEn ?? opts?.humanMessage ?? "";
  const result: PaymentTrackResult = {
    ok: status === "completed",
    status,
    retriesUsed,
    humanMessage,
    resultDescription: opts?.resultDescription,
    transactionCode: opts?.transactionCode,
  };

  if (channel) {
    result.channelPayload = formatForChannel(channel, status, humanMessage, opts?.transactionCode);
  }

  return result;
}

function formatForChannel(
  channel: string,
  status: PaymentTrackResult["status"],
  message: string,
  transactionCode?: string,
): ChannelPayload {
  const emoji = status === "completed" ? "✅" : status === "pending" ? "⏳" : "❌";

  if (channel === "telegram") {
    const buttons: Array<{ text: string; callback_data?: string; url?: string }> = [];
    if (status === "pending") {
      buttons.push({ text: "🔄 Check Again", callback_data: `mpesa_check_${transactionCode ?? "retry"}` });
    }
    if (status === "completed" && transactionCode) {
      buttons.push({ text: "🧾 View Receipt", callback_data: `receipt_${transactionCode}` });
    }

    return {
      channel: "telegram",
      text: `${emoji} <b>M-Pesa Status</b>\n\n${message}`,
      protectContent: true,
      replyMarkup: buttons.length > 0 ? { inline_keyboard: [buttons] } : undefined,
    };
  }

  if (channel === "whatsapp") {
    return {
      channel: "whatsapp",
      text: `${emoji} *M-Pesa Status*\n\n${message}`,
      protectContent: true,
    };
  }

  return {
    channel: channel ?? "web",
    text: `${emoji} ${message}`,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function logPaymentTrack(
  env: Env,
  tenantId: string,
  reference: string,
  status: string,
): Promise<void> {
  try {
    await env.PLATFORM_DB.prepare(
      `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
       VALUES (?, ?, 'system', 'mpesa-tracker', 'payment_status_checked', 'payment', ?, ?)`,
    )
      .bind(generateEntityId("aud"), tenantId, reference, JSON.stringify({ status }))
      .run();
  } catch (err) {
    log("warn", "Failed to log payment track event", { error: String(err) });
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
