/** Normalize a phone number to E.164 format (Kenya-centric). */
export function normalizeE164(phone: string): string {
  let cleaned = phone.replace(/[\s\-()]/g, "");

  // Handle Kenya-specific formats
  if (cleaned.startsWith("0") && cleaned.length === 10) {
    cleaned = "+254" + cleaned.slice(1);
  } else if (cleaned.startsWith("254") && !cleaned.startsWith("+")) {
    cleaned = "+" + cleaned;
  } else if (!cleaned.startsWith("+")) {
    cleaned = "+" + cleaned;
  }

  return cleaned;
}
