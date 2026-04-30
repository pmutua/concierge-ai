// =============================================================================
// Environment Bindings (Cloudflare Worker)
// =============================================================================

export interface Env {
  // Durable Objects
  DOMAIN_ORCHESTRATOR: DurableObjectNamespace;
  WORKFLOW_SUB_AGENT: DurableObjectNamespace;
  CONCIERGE_INTERNAL_AGENT: DurableObjectNamespace;

  // D1
  PLATFORM_DB: D1Database;

  // KV
  CACHE_KV: KVNamespace;
  SESSION_KV: KVNamespace;

  // R2
  PLATFORM_R2: R2Bucket;

  // Queues
  WEBHOOK_QUEUE: Queue;
  ANALYTICS_QUEUE: Queue;

  // Workers AI
  AI: Ai;

  // Vars (non-secret, set in wrangler.jsonc)
  ENVIRONMENT: string;
  LOG_LEVEL: string;
  DARAJA_BASE_URL: string;
  DARAJA_ENV: string;
  DARAJA_TRANSACTION_TYPE: string;
  TELEGRAM_API: string;
  ALLOWED_ORIGINS?: string;
  PAYSTACK_BASE_URL?: string;
  DASHBOARD_URL?: string;

  // Secrets (set via `wrangler secret put`)
  WHATSAPP_VERIFY_TOKEN: string;
  WHATSAPP_API_TOKEN: string;
  CF_ACCESS_TEAM_DOMAIN: string;
  CF_ACCESS_AUD: string;
  CONCIERGE_INTERNAL_SECRET: string;
  LANGOPAY_A2A_SECRET: string;
  DARAJA_CONSUMER_KEY: string;
  DARAJA_CONSUMER_SECRET: string;
  DARAJA_SHORTCODE: string;
  DARAJA_PASSKEY: string;
  DARAJA_CALLBACK_URL: string;
  DARAJA_INITIATOR_NAME?: string;
  DARAJA_SECURITY_CREDENTIAL?: string;
  DARAJA_RESULT_URL?: string;
  DARAJA_TIMEOUT_URL?: string;
  DARAJA_B2C_COMMAND_ID?: string;
  DARAJA_BILL_MANAGER_ENDPOINT?: string;
  DARAJA_IDENTIFIER_TYPE?: string;
  PAYSTACK_SECRET_KEY?: string;
  PAYSTACK_WEBHOOK_SECRET?: string;
  TELEGRAM_BOT_TOKEN: string;
}
