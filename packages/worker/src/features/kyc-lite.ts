// =============================================================================
// Concierge AI — KYC Lite Validation
// =============================================================================
// Kenya-specific KYC validation for customer onboarding.
// Validates national ID format, phone number, and name consistency.
//
// Does NOT replace a licensed KYC provider — this is "lite" validation for
// SME-level onboarding where full eKYC integration is not yet available.
//
// Tiers:
//   - none: no KYC collected
//   - basic: name + phone + ID number (format validated)
//   - full: basic + ID document verified + name match confirmed
// =============================================================================

import type { Env } from "../shared/types";
import { log, generateEntityId } from "../shared/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface KycSubmission {
  tenantId: string;
  subscriberId: string;
  fullName: string;
  idNumber: string;
  phoneNumber: string;
  channel?: string;
  consentGiven: boolean;
}

export interface KycValidationResult {
  ok: boolean;
  tier: "none" | "basic" | "full";
  flags: KycFlag[];
  subscriberUpdated: boolean;
  message: string;
  messageSwahili: string;
}

export interface KycFlag {
  field: string;
  issue: string;
  severity: "warning" | "error";
}

// ---------------------------------------------------------------------------
// Validator
// ---------------------------------------------------------------------------

export async function validateKycLite(
  submission: KycSubmission,
  env: Env,
): Promise<KycValidationResult> {
  const flags: KycFlag[] = [];

  // Consent check
  if (!submission.consentGiven) {
    return {
      ok: false,
      tier: "none",
      flags: [{ field: "consent", issue: "KYC consent not given", severity: "error" }],
      subscriberUpdated: false,
      message: "KYC consent is required before collecting personal data (Data Protection Act 2019).",
      messageSwahili: "Ridhaa ya KYC inahitajika kabla ya kukusanya data binafsi (Sheria ya Ulinzi wa Data 2019).",
    };
  }

  // Validate name
  const nameResult = validateName(submission.fullName);
  if (nameResult) flags.push(nameResult);

  // Validate Kenya National ID
  const idResult = validateKenyaId(submission.idNumber);
  if (idResult) flags.push(idResult);

  // Validate phone (must be Kenyan)
  const phoneResult = validateKenyaPhone(submission.phoneNumber);
  if (phoneResult) flags.push(phoneResult);

  // If any error-level flags, reject
  const hasErrors = flags.some((f) => f.severity === "error");
  if (hasErrors) {
    return {
      ok: false,
      tier: "none",
      flags,
      subscriberUpdated: false,
      message: `KYC validation failed: ${flags.filter((f) => f.severity === "error").map((f) => f.issue).join("; ")}`,
      messageSwahili: "Uthibitishaji wa KYC umeshindikana. Tafadhali angalia taarifa ulizotoa.",
    };
  }

  // All basic checks passed — update subscriber record
  try {
    await env.PLATFORM_DB.prepare(
      `UPDATE subscribers
       SET name = ?, kyc_status = 'basic', updated_at = datetime('now')
       WHERE id = ? AND tenant_id = ?`,
    )
      .bind(submission.fullName, submission.subscriberId, submission.tenantId)
      .run();

    // Log consent
    await env.PLATFORM_DB.prepare(
      `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
       VALUES (?, ?, 'subscriber', ?, 'kyc_basic_completed', 'subscriber', ?, ?)`,
    )
      .bind(
        generateEntityId("aud"),
        submission.tenantId,
        submission.subscriberId,
        submission.subscriberId,
        JSON.stringify({
          consent: true,
          consentTimestamp: new Date().toISOString(),
          purpose: "customer_onboarding",
          channel: submission.channel,
          hasWarnings: flags.length > 0,
        }),
      )
      .run();
  } catch (err) {
    log("error", "Failed to update subscriber KYC", { error: String(err) });
    return {
      ok: false,
      tier: "none",
      flags,
      subscriberUpdated: false,
      message: "Failed to save KYC data. Please try again.",
      messageSwahili: "Imeshindikana kuhifadhi data ya KYC. Tafadhali jaribu tena.",
    };
  }

  const warningMsg = flags.length > 0
    ? ` Note: ${flags.map((f) => f.issue).join("; ")}`
    : "";

  return {
    ok: true,
    tier: "basic",
    flags,
    subscriberUpdated: true,
    message: `KYC basic verification completed for ${submission.fullName}.${warningMsg}`,
    messageSwahili: `Uthibitishaji wa KYC umekamilika kwa ${submission.fullName}.`,
  };
}

// ---------------------------------------------------------------------------
// Validation Rules
// ---------------------------------------------------------------------------

function validateName(name: string): KycFlag | null {
  const trimmed = name.trim();
  if (trimmed.length < 3) {
    return { field: "fullName", issue: "Name is too short (minimum 3 characters)", severity: "error" };
  }
  // Check for at least two name parts
  const parts = trimmed.split(/\s+/);
  if (parts.length < 2) {
    return { field: "fullName", issue: "Please provide full name (first and last)", severity: "warning" };
  }
  // Check for suspicious characters
  if (/[0-9@#$%^&*()_+=]/.test(trimmed)) {
    return { field: "fullName", issue: "Name contains unexpected characters", severity: "warning" };
  }
  return null;
}

function validateKenyaId(idNumber: string): KycFlag | null {
  const cleaned = idNumber.replace(/\s+/g, "");

  // Kenya national ID: 7–9 digits
  if (!/^\d{7,9}$/.test(cleaned)) {
    return {
      field: "idNumber",
      issue: "Kenya national ID must be 7–9 digits",
      severity: "error",
    };
  }

  // Leading zeros check (valid IDs can start with 0)
  // No further validation possible without government API
  return null;
}

function validateKenyaPhone(phone: string): KycFlag | null {
  // Normalize: remove spaces, dashes, and plus
  const cleaned = phone.replace(/[\s\-+]/g, "");

  // Accept: 0712345678, 254712345678, +254712345678
  const kenyanPattern = /^(?:254|0)?[17]\d{8}$/;

  if (!kenyanPattern.test(cleaned)) {
    return {
      field: "phoneNumber",
      issue: "Phone number must be a valid Kenyan mobile number (e.g., 0712345678 or +254712345678)",
      severity: "error",
    };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Channel Formatting for KYC Collection
// ---------------------------------------------------------------------------

/**
 * Generate channel-specific prompts for collecting KYC data step by step.
 */
export function getKycCollectionPrompts(channel: "whatsapp" | "telegram" | "sms" | "web"): KycCollectionFlow {
  if (channel === "telegram") {
    return {
      steps: [
        {
          field: "consent",
          prompt: "Before we proceed, we need to verify your identity as required by Kenya's Data Protection Act.\n\nDo you consent to providing your details for account verification?",
          replyMarkup: {
            inline_keyboard: [
              [
                { text: "✅ I Consent", callback_data: "kyc_consent_yes" },
                { text: "❌ No Thanks", callback_data: "kyc_consent_no" },
              ],
            ],
          },
        },
        {
          field: "fullName",
          prompt: "Please enter your full name as it appears on your national ID:",
          forceReply: { placeholder: "e.g., John Kamau Mwangi" },
        },
        {
          field: "idNumber",
          prompt: "Enter your Kenya National ID number (7–9 digits):",
          forceReply: { placeholder: "e.g., 12345678" },
        },
        {
          field: "phoneNumber",
          prompt: "Confirm your phone number:",
          forceReply: { placeholder: "e.g., 0712345678" },
        },
      ],
    };
  }

  // Default (WhatsApp, SMS, Web)
  return {
    steps: [
      {
        field: "consent",
        prompt: "Before we proceed, we need to verify your identity (Data Protection Act 2019). Do you consent? Reply YES or NO.",
      },
      {
        field: "fullName",
        prompt: "Please enter your full name as shown on your National ID:",
      },
      {
        field: "idNumber",
        prompt: "Enter your Kenya National ID number (7–9 digits):",
      },
      {
        field: "phoneNumber",
        prompt: "Confirm your phone number (e.g., 0712345678):",
      },
    ],
  };
}

interface KycCollectionStep {
  field: string;
  prompt: string;
  replyMarkup?: unknown;
  forceReply?: { placeholder: string };
}

interface KycCollectionFlow {
  steps: KycCollectionStep[];
}
