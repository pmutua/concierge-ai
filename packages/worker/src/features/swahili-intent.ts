// =============================================================================
// Concierge AI — Swahili Intent Parser
// =============================================================================
// Parses business intents from Swahili, Sheng, and code-switched messages
// using Workers AI (Llama 3.1 8B) with few-shot prompting.
//
// Returns: intent, confidence, detected language, English translation,
// and a suggested response in the detected language.
// =============================================================================

import type { Env } from "../shared/types";
import { log, generateEntityId } from "../shared/utils";
import { AI_MODEL_INTENT } from "../config/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type BusinessIntent =
  | "pricing_inquiry"
  | "payment_support"
  | "hot_lead"
  | "support_request"
  | "timeline_inquiry"
  | "price_objection"
  | "booking_request"
  | "product_inquiry"
  | "complaint"
  | "greeting"
  | "cancel_request"
  | "refund_request"
  | "unknown";

export interface IntentParseResult {
  intent: BusinessIntent;
  confidence: number;
  detectedLanguage: "en" | "sw" | "sheng" | "mix";
  englishTranslation: string;
  suggestedResponse: string;
  suggestedResponseLanguage: "en" | "sw";
}

export interface IntentParseRequest {
  tenantId: string;
  subscriberId?: string;
  message: string;
  channel?: string;
}

// ---------------------------------------------------------------------------
// Few-Shot Examples
// ---------------------------------------------------------------------------

const SWAHILI_FEW_SHOT_EXAMPLES = `
Examples of Swahili/Sheng messages and their business intents:

Message: "Nataka kujua bei"
Intent: pricing_inquiry | Language: sw | Translation: "I want to know the price"

Message: "Nimetuma pesa, sijapata receipt"
Intent: payment_support | Language: sw | Translation: "I sent money but haven't received a receipt"

Message: "Niko tayari kununua"
Intent: hot_lead | Language: sw | Translation: "I'm ready to buy"

Message: "Naomba mnisaidie"
Intent: support_request | Language: sw | Translation: "Please help me"

Message: "Lini mtaweza?"
Intent: timeline_inquiry | Language: sw | Translation: "When will you be able to?"

Message: "Bei yenu ni ghali sana"
Intent: price_objection | Language: sw | Translation: "Your prices are too expensive"

Message: "Nataka kubooking"
Intent: booking_request | Language: mix | Translation: "I want to make a booking"

Message: "Mna nini ya kuuza?"
Intent: product_inquiry | Language: sw | Translation: "What do you have for sale?"

Message: "Huduma yenu ni mbaya sana"
Intent: complaint | Language: sw | Translation: "Your service is very poor"

Message: "Habari, niko interested na biashara yenu"
Intent: hot_lead | Language: mix | Translation: "Hi, I'm interested in your business"

Message: "Niache tu, siwezi continue"
Intent: cancel_request | Language: mix | Translation: "Just leave me, I can't continue"

Message: "Nataka pesa yangu irudishwe"
Intent: refund_request | Language: sw | Translation: "I want my money returned"

Message: "Sasa hivi mna room available?"
Intent: product_inquiry | Language: mix | Translation: "Do you have a room available right now?"

Message: "Nipe quotation ya cement bags 50"
Intent: pricing_inquiry | Language: mix | Translation: "Give me a quotation for 50 cement bags"

Message: "Daktari yuko leo?"
Intent: booking_request | Language: sw | Translation: "Is the doctor in today?"
`.trim();

// ---------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------

export async function parseSwahiliIntent(
  req: IntentParseRequest,
  env: Env,
): Promise<IntentParseResult> {
  const detectedLang = detectLanguage(req.message);

  // For pure English messages, use a simpler classification
  if (detectedLang === "en") {
    return parseEnglishIntent(req, env);
  }

  const systemPrompt = `You are a business message classifier for Kenyan SMEs.
Given a customer message (in Swahili, Sheng, or mixed Swahili-English), extract:
1. The business intent (one of: pricing_inquiry, payment_support, hot_lead, support_request, timeline_inquiry, price_objection, booking_request, product_inquiry, complaint, greeting, cancel_request, refund_request, unknown)
2. A confidence score (0.0 to 1.0)
3. The detected language (sw, sheng, or mix)
4. An English translation of the message
5. A suggested business response in Swahili

${SWAHILI_FEW_SHOT_EXAMPLES}

Respond ONLY with valid JSON. No explanations.`;

  const userPrompt = `Message: "${req.message}"

Respond with JSON: {"intent":"...","confidence":0.0,"language":"...","translation":"...","response":"..."}`;

  try {
    const aiResult = await env.AI.run(AI_MODEL_INTENT as Parameters<typeof env.AI.run>[0], {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: 200,
    }) as { response?: string };

    const responseText = aiResult.response ?? "";

    const parsed = extractJson(responseText);

    if (parsed) {
      const result: IntentParseResult = {
        intent: validateIntent(parsed.intent),
        confidence: clampConfidence(parsed.confidence),
        detectedLanguage: validateLanguage(parsed.language ?? detectedLang),
        englishTranslation: String(parsed.translation ?? req.message),
        suggestedResponse: String(parsed.response ?? ""),
        suggestedResponseLanguage: "sw",
      };

      // Log for analytics and training
      await logIntent(env, req, result);
      return result;
    }
  } catch (err) {
    log("warn", "Swahili intent AI parse failed, falling back to keyword", {
      error: String(err),
    });
  }

  // Fallback: keyword-based classification
  return keywordFallback(req, env);
}

// ---------------------------------------------------------------------------
// English Intent Parser (simpler path)
// ---------------------------------------------------------------------------

async function parseEnglishIntent(
  req: IntentParseRequest,
  env: Env,
): Promise<IntentParseResult> {
  // Use keyword matching for English — faster and cheaper than AI
  const msg = req.message.toLowerCase();

  const result = keywordMatch(msg, "en");
  await logIntent(env, req, result);
  return result;
}

// ---------------------------------------------------------------------------
// Language Detection (heuristic)
// ---------------------------------------------------------------------------

const SWAHILI_MARKERS = [
  "habari", "sawa", "asante", "karibu", "tafadhali", "nataka", "naomba",
  "nimetuma", "pesa", "bei", "kununua", "kuuza", "daktari", "niko",
  "kupata", "sijapata", "niache", "kubooking", "mnisaidie", "mtaweza",
  "nimefika", "biashara", "huduma", "ghali", "nafuu", "nilipe", "malipo",
  "saidia", "hapana", "ndio", "leo", "kesho", "wiki", "mwezi",
  "simu", "namba", "shida", "tatizo", "wasiliana",
];

const SHENG_MARKERS = [
  "maze", "buda", "siste", "fiti", "poa", "niaje", "mambo", "vipi",
  "dem", "msee", "doh", "kashee", "mtu", "mbogi",
];

function detectLanguage(message: string): "en" | "sw" | "sheng" | "mix" {
  const words = message.toLowerCase().split(/\s+/);
  let swScore = 0;
  let shengScore = 0;
  let enScore = 0;

  for (const word of words) {
    if (SWAHILI_MARKERS.includes(word)) swScore++;
    else if (SHENG_MARKERS.includes(word)) shengScore++;
    else enScore++;
  }

  const total = words.length || 1;
  const swRatio = swScore / total;
  const shengRatio = shengScore / total;

  if (shengRatio > 0.3) return "sheng";
  if (swRatio > 0.5) return "sw";
  if (swRatio > 0.2 || shengRatio > 0.1) return "mix";
  return "en";
}

// ---------------------------------------------------------------------------
// Keyword Fallback
// ---------------------------------------------------------------------------

function keywordFallback(
  req: IntentParseRequest,
  env: Env,
): IntentParseResult {
  const result = keywordMatch(req.message.toLowerCase(), "sw");
  // Fire-and-forget log
  logIntent(env, req, result).catch(() => {});
  return result;
}

function keywordMatch(msg: string, defaultLang: "en" | "sw"): IntentParseResult {
  const patterns: Array<{ keywords: string[]; intent: BusinessIntent; confidence: number }> = [
    { keywords: ["bei", "price", "cost", "quotation", "quote", "how much", "bei gani", "gharama"], intent: "pricing_inquiry", confidence: 0.75 },
    { keywords: ["receipt", "sijapata", "nimetuma pesa", "payment confirm", "mpesa", "transaction"], intent: "payment_support", confidence: 0.8 },
    { keywords: ["tayari kununua", "ready to buy", "interested", "i want to buy", "nataka kununua"], intent: "hot_lead", confidence: 0.85 },
    { keywords: ["help", "saidia", "mnisaidie", "assist", "support"], intent: "support_request", confidence: 0.7 },
    { keywords: ["when", "lini", "mtaweza", "timeline", "muda"], intent: "timeline_inquiry", confidence: 0.7 },
    { keywords: ["ghali", "expensive", "too much", "cheaper", "discount", "nafuu", "punguza"], intent: "price_objection", confidence: 0.75 },
    { keywords: ["book", "booking", "appoint", "reserve", "kubooking", "daktari"], intent: "booking_request", confidence: 0.8 },
    { keywords: ["product", "service", "sell", "kuuza", "mna nini", "available", "stock"], intent: "product_inquiry", confidence: 0.7 },
    { keywords: ["complaint", "malalamiko", "mbaya", "poor", "terrible", "disappointed", "shida"], intent: "complaint", confidence: 0.8 },
    { keywords: ["habari", "hello", "hi", "hey", "mambo", "sasa", "niaje"], intent: "greeting", confidence: 0.9 },
    { keywords: ["cancel", "niache", "stop", "acha", "unsubscribe"], intent: "cancel_request", confidence: 0.85 },
    { keywords: ["refund", "rudisha", "irudishwe", "return money", "pesa yangu"], intent: "refund_request", confidence: 0.85 },
  ];

  for (const pattern of patterns) {
    if (pattern.keywords.some((kw) => msg.includes(kw))) {
      return {
        intent: pattern.intent,
        confidence: pattern.confidence,
        detectedLanguage: defaultLang === "sw" ? "sw" : "en",
        englishTranslation: msg,
        suggestedResponse: "",
        suggestedResponseLanguage: defaultLang === "sw" ? "sw" : "en",
      };
    }
  }

  return {
    intent: "unknown",
    confidence: 0.3,
    detectedLanguage: defaultLang,
    englishTranslation: msg,
    suggestedResponse: "",
    suggestedResponseLanguage: defaultLang === "sw" ? "sw" : "en",
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function extractJson(text: string): Record<string, unknown> | null {
  try {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
  } catch {
    // ignore parse errors
  }
  return null;
}

function validateIntent(intent: unknown): BusinessIntent {
  const valid: BusinessIntent[] = [
    "pricing_inquiry", "payment_support", "hot_lead", "support_request",
    "timeline_inquiry", "price_objection", "booking_request", "product_inquiry",
    "complaint", "greeting", "cancel_request", "refund_request", "unknown",
  ];
  return valid.includes(intent as BusinessIntent) ? (intent as BusinessIntent) : "unknown";
}

function validateLanguage(lang: unknown): "en" | "sw" | "sheng" | "mix" {
  const valid = ["en", "sw", "sheng", "mix"];
  return valid.includes(lang as string) ? (lang as IntentParseResult["detectedLanguage"]) : "en";
}

function clampConfidence(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0.5;
  return Math.max(0, Math.min(1, n));
}

async function logIntent(
  env: Env,
  req: IntentParseRequest,
  result: IntentParseResult,
): Promise<void> {
  try {
    await env.PLATFORM_DB.prepare(
      `INSERT INTO intent_logs (id, tenant_id, subscriber_id, raw_message, detected_language, parsed_intent, confidence, channel)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        generateEntityId("int"),
        req.tenantId,
        req.subscriberId ?? null,
        req.message.slice(0, 500),
        result.detectedLanguage,
        result.intent,
        result.confidence,
        req.channel ?? null,
      )
      .run();
  } catch (err) {
    log("warn", "Failed to log intent parse", { error: String(err) });
  }
}
