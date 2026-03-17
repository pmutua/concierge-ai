const PIN_WITH_CONTEXT_REGEX = /\b(pin|mpesa pin|m-pesa pin)\b.*?\b\d{4,6}\b/i;
const PIN_NUMBER_REGEX = /\b\d{4,6}\b/g;

interface PinRedactionResult {
  detected: boolean;
  redacted: string;
  matches: string[];
}

export function detectAndRedactPin(message: string): PinRedactionResult {
  const matches = message.match(PIN_WITH_CONTEXT_REGEX);
  if (!matches) {
    return { detected: false, redacted: message, matches: [] };
  }

  const redacted = message.replace(PIN_NUMBER_REGEX, "****");
  return {
    detected: true,
    redacted,
    matches: Array.isArray(matches) ? matches : [matches],
  };
}
