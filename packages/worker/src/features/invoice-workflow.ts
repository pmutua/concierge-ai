// =============================================================================
// Concierge AI — Invoice-to-M-Pesa Approval Workflow
// =============================================================================
// Accepts a supplier invoice, extracts key fields, and generates a pre-filled
// STK Push request that requires human approval before execution.
//
// Flow:
//   1. Receive invoice data (parsed by document agent or manual entry)
//   2. Validate: amount, Paybill/Till, description
//   3. Check for duplicate invoices
//   4. Generate approval request with one-tap approve via channel
//   5. On approval: fire STK Push via PaymentOrchestrator
//   6. On completion: generate receipt and close the loop
// =============================================================================

import type { Env } from "../shared/types";
import { log, generateEntityId } from "../shared/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface InvoiceSubmission {
  tenantId: string;
  subscriberId?: string;
  invoiceNumber: string;
  supplierName: string;
  supplierPaybill?: string;
  supplierTill?: string;
  amount: number;
  currency?: string;
  vatAmount?: number;
  dueDate?: string;
  lineItems?: LineItem[];
  description: string;
  channel?: "whatsapp" | "telegram" | "email" | "web";
}

interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface InvoiceApprovalRequest {
  id: string;
  tenantId: string;
  invoiceNumber: string;
  supplierName: string;
  amount: number;
  currency: string;
  payTo: string;
  payToType: "paybill" | "till";
  description: string;
  status: "pending_approval" | "approved" | "rejected" | "paid" | "failed";
  channelMessage: ChannelApprovalMessage;
}

interface ChannelApprovalMessage {
  channel: string;
  text: string;
  replyMarkup?: unknown;
  protectContent?: boolean;
}

export interface InvoiceProcessResult {
  ok: boolean;
  approvalRequest?: InvoiceApprovalRequest;
  duplicate?: boolean;
  error?: string;
}

// ---------------------------------------------------------------------------
// Invoice Processing
// ---------------------------------------------------------------------------

export async function processInvoice(
  submission: InvoiceSubmission,
  env: Env,
): Promise<InvoiceProcessResult> {
  const currency = submission.currency ?? "KES";

  // Validate required fields
  const validationError = validateInvoice(submission);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  // Check for duplicate invoice
  const isDuplicate = await checkDuplicateInvoice(
    submission.tenantId,
    submission.invoiceNumber,
    env,
  );
  if (isDuplicate) {
    return {
      ok: false,
      duplicate: true,
      error: `Invoice ${submission.invoiceNumber} has already been submitted. Please check existing records.`,
    };
  }

  // Determine pay-to details
  const payTo = submission.supplierPaybill ?? submission.supplierTill ?? "";
  const payToType: "paybill" | "till" = submission.supplierPaybill ? "paybill" : "till";

  if (!payTo) {
    return {
      ok: false,
      error: "Supplier Paybill or Till number is required for M-Pesa payment.",
    };
  }

  const id = generateEntityId("inv");

  // Store invoice approval request
  try {
    await env.PLATFORM_DB.prepare(
      `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
       VALUES (?, ?, 'system', 'invoice-workflow', 'invoice_submitted', 'invoice', ?, ?)`,
    )
      .bind(
        generateEntityId("aud"),
        submission.tenantId,
        id,
        JSON.stringify({
          invoiceNumber: submission.invoiceNumber,
          supplierName: submission.supplierName,
          amount: submission.amount,
          currency,
          payTo,
          payToType,
          status: "pending_approval",
        }),
      )
      .run();
  } catch (err) {
    log("warn", "Failed to log invoice submission", { error: String(err) });
  }

  // Store in KV for quick retrieval during approval flow
  await env.CACHE_KV.put(
    `inv:approval:${id}`,
    JSON.stringify({
      id,
      tenantId: submission.tenantId,
      invoiceNumber: submission.invoiceNumber,
      supplierName: submission.supplierName,
      amount: submission.amount,
      currency,
      payTo,
      payToType,
      description: submission.description,
      subscriberId: submission.subscriberId,
      vatAmount: submission.vatAmount,
      dueDate: submission.dueDate,
      status: "pending_approval",
    }),
    { expirationTtl: 86400 }, // 24 hours
  );

  const channelMessage = buildApprovalMessage(
    submission.channel ?? "dashboard",
    id,
    submission.invoiceNumber,
    submission.supplierName,
    submission.amount,
    currency,
    payTo,
    payToType,
    submission.description,
  );

  return {
    ok: true,
    approvalRequest: {
      id,
      tenantId: submission.tenantId,
      invoiceNumber: submission.invoiceNumber,
      supplierName: submission.supplierName,
      amount: submission.amount,
      currency,
      payTo,
      payToType,
      description: submission.description,
      status: "pending_approval",
      channelMessage,
    },
  };
}

/**
 * Handle approval or rejection of an invoice payment.
 */
export async function handleInvoiceApproval(
  approvalId: string,
  decision: "approved" | "rejected",
  approvedBy: string,
  env: Env,
): Promise<{ ok: boolean; message: string }> {
  const raw = await env.CACHE_KV.get(`inv:approval:${approvalId}`, "json");
  if (!raw) {
    return { ok: false, message: "Approval request not found or expired." };
  }

  const approval = raw as Record<string, unknown>;

  // Update status
  approval.status = decision;
  await env.CACHE_KV.put(`inv:approval:${approvalId}`, JSON.stringify(approval), {
    expirationTtl: 86400,
  });

  // Audit log
  await env.PLATFORM_DB.prepare(
    `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
     VALUES (?, ?, 'admin', ?, ?, 'invoice', ?, ?)`,
  )
    .bind(
      generateEntityId("aud"),
      approval.tenantId as string,
      approvedBy,
      decision === "approved" ? "invoice_approved" : "invoice_rejected",
      approvalId,
      JSON.stringify({ decision, approvedBy, timestamp: new Date().toISOString() }),
    )
    .run();

  if (decision === "rejected") {
    return { ok: true, message: `Invoice ${approval.invoiceNumber} payment rejected.` };
  }

  // Approved — the caller should now initiate the STK Push via PaymentOrchestrator.
  // We don't auto-initiate here because the PaymentOrchestrator needs full request context.
  return {
    ok: true,
    message: `Invoice ${approval.invoiceNumber} approved. Ready for M-Pesa payment of ${approval.currency} ${approval.amount} to ${approval.payTo}.`,
  };
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function validateInvoice(submission: InvoiceSubmission): string | null {
  if (!submission.invoiceNumber?.trim()) {
    return "Invoice number is required.";
  }
  if (!submission.supplierName?.trim()) {
    return "Supplier name is required.";
  }
  if (!submission.amount || submission.amount <= 0) {
    return "Invoice amount must be greater than 0.";
  }
  if (submission.amount > 10_000_000) {
    return "Invoice amount exceeds maximum limit (KES 10,000,000). Contact support for large payments.";
  }
  return null;
}

async function checkDuplicateInvoice(
  tenantId: string,
  invoiceNumber: string,
  env: Env,
): Promise<boolean> {
  const row = await env.PLATFORM_DB.prepare(
    `SELECT id FROM audit_log
     WHERE tenant_id = ? AND action = 'invoice_submitted' AND resource_type = 'invoice'
       AND json_extract(metadata, '$.invoiceNumber') = ?
     LIMIT 1`,
  )
    .bind(tenantId, invoiceNumber)
    .first();

  return !!row;
}

// ---------------------------------------------------------------------------
// Channel Approval Messages
// ---------------------------------------------------------------------------

function buildApprovalMessage(
  channel: string,
  approvalId: string,
  invoiceNumber: string,
  supplierName: string,
  amount: number,
  currency: string,
  payTo: string,
  payToType: "paybill" | "till",
  description: string,
): ChannelApprovalMessage {
  const formatted = `${currency} ${amount.toLocaleString("en-KE")}`;
  const payLabel = payToType === "paybill" ? "Paybill" : "Till";

  if (channel === "telegram") {
    return {
      channel: "telegram",
      text: [
        "📋 <b>Invoice Payment Approval</b>",
        "",
        `<b>Invoice:</b> ${invoiceNumber}`,
        `<b>Supplier:</b> ${supplierName}`,
        `<b>Amount:</b> ${formatted}`,
        `<b>${payLabel}:</b> ${payTo}`,
        `<b>For:</b> ${description}`,
        "",
        "Approve this payment?",
      ].join("\n"),
      protectContent: true,
      replyMarkup: {
        inline_keyboard: [
          [
            { text: "✅ Approve & Pay", callback_data: `inv_approve_${approvalId}` },
            { text: "❌ Reject", callback_data: `inv_reject_${approvalId}` },
          ],
        ],
      },
    };
  }

  if (channel === "whatsapp") {
    return {
      channel: "whatsapp",
      text: [
        "📋 *Invoice Payment Approval*",
        "",
        `*Invoice:* ${invoiceNumber}`,
        `*Supplier:* ${supplierName}`,
        `*Amount:* ${formatted}`,
        `*${payLabel}:* ${payTo}`,
        `*For:* ${description}`,
        "",
        "Reply APPROVE or REJECT",
      ].join("\n"),
      protectContent: true,
    };
  }

  // Dashboard / email
  return {
    channel,
    text: `Invoice ${invoiceNumber} from ${supplierName} for ${formatted}. Pay to ${payLabel} ${payTo}. Awaiting approval.`,
  };
}
