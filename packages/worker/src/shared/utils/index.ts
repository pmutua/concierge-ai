// =============================================================================
// Concierge AI — Shared Utilities (Barrel Export)
// =============================================================================
// Re-exports all utilities from focused modules.
// Existing imports from "../shared/utils" continue to work unchanged.
// =============================================================================

export { generateCorrelationId, generateEntityId } from "./id";
export { normalizeE164 } from "./phone";
export { log } from "./logging";
export { safeJsonParse, secureCompare } from "./crypto";
export { jsonResponse, errorResponse } from "./response";
export { detectAndRedactPin } from "./pin-redaction";
