// =============================================================================
// Kynes MAP — Constants & Configuration
// =============================================================================
// Centralizes magic numbers, limits, and feature flags.
// =============================================================================

/** Application version (matches package.json) */
export const APP_VERSION = "0.1.0";

// ---------------------------------------------------------------------------
// Conversation & History Limits
// ---------------------------------------------------------------------------

export const MAX_CONVERSATION_HISTORY_TURNS = 20;
export const MAX_ACTIVITY_STREAM_SIZE = 200;

// ---------------------------------------------------------------------------
// KV Cache TTLs (seconds)
// ---------------------------------------------------------------------------

export const KV_CHANNEL_CACHE_TTL = 60;
export const KV_SESSION_CACHE_TTL = 3600;

// ---------------------------------------------------------------------------
// AI Model Configuration
// ---------------------------------------------------------------------------

export const AI_MODEL_INTENT = "@cf/meta/llama-3.1-8b-instruct";
export const AI_MODEL_WORKFLOW = "@cf/meta/llama-3.1-8b-instruct";

export const AI_MAX_TOKENS_INTENT = 50;
export const AI_MAX_TOKENS_WORKFLOW = 500;

// ---------------------------------------------------------------------------
// Entity ID Prefixes
// ---------------------------------------------------------------------------

export const ID_PREFIX = {
  tenant: "ten",
  subscriber: "sub",
  workflow: "wf",
  payment: "pay",
  audit: "aud",
  step: "step",
} as const;

// ---------------------------------------------------------------------------
// WhatsApp Cloud API
// ---------------------------------------------------------------------------

export const WHATSAPP_API_BASE = "https://graph.facebook.com/v21.0";
export const WHATSAPP_API_VERSION = "v21.0";

// ---------------------------------------------------------------------------
// Payment Defaults
// ---------------------------------------------------------------------------

export const DEFAULT_CURRENCY = "KES";

// ---------------------------------------------------------------------------
// Plan Limits (credits per billing cycle)
// ---------------------------------------------------------------------------

export const PLAN_CREDIT_LIMITS: Record<string, number> = {
  starter: 500,
  growth: 5000,
  professional: 25000,
  enterprise: Infinity,
};

export const PLAN_SUBSCRIBER_LIMITS: Record<string, number> = {
  starter: 100,
  growth: 1000,
  professional: 10000,
  enterprise: Infinity,
};
