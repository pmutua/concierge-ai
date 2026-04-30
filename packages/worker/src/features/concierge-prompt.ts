// Hotel Booking Concierge — system prompt builder and lead scoring
import type { IntentDefinition } from "../config/domains";

// ---------------------------------------------------------------------------
// Lead Scoring
// ---------------------------------------------------------------------------

export interface LeadScoreResult {
  score: number;
  signals: string[];
  shouldCaptureLead: boolean;
  shouldConvert: boolean;
}

const LEAD_SCORE_INTENTS: Record<string, number> = {
  get_price: 2,
  check_availability: 3,
  make_booking: 5,
  pay_deposit: 5,
  confirm_booking: 5,
};

const PURCHASE_KEYWORDS = [
  "book", "reserve", "confirm", "nataka kubook", "lipa",
  "pay", "available", "how much", "bei gani", "nafasi",
];

const PREFERENCE_KEYWORDS = [
  "prefer", "better", "rather", "that one", "option",
  "first one", "second", "deluxe", "suite", "standard",
];

/** Compute lead score from conversation context */
export function computeLeadScore(
  conversationTurns: { role: string; content: string }[],
  currentIntent: string | null,
): LeadScoreResult {
  let score = 1; // +1 for opening conversation
  const signals: string[] = ["conversation_opened"];

  const userMessages = conversationTurns
    .filter((t) => t.role === "user")
    .map((t) => t.content.toLowerCase());

  // Score from current intent
  if (currentIntent && LEAD_SCORE_INTENTS[currentIntent]) {
    score += LEAD_SCORE_INTENTS[currentIntent];
    signals.push(`intent:${currentIntent}`);
  }

  // Score from historical messages
  for (const msg of userMessages) {
    if (PURCHASE_KEYWORDS.some((kw) => msg.includes(kw))) {
      if (!signals.includes("purchase_keyword")) {
        score += 2;
        signals.push("purchase_keyword");
      }
    }
    if (PREFERENCE_KEYWORDS.some((kw) => msg.includes(kw))) {
      if (!signals.includes("preference_expressed")) {
        score += 3;
        signals.push("preference_expressed");
      }
    }
  }

  // Score bump for guest count or occasion mention
  const contextSignals = ["guest", "people", "watu", "honeymoon", "anniversary", "birthday", "family", "business"];
  if (userMessages.some((m) => contextSignals.some((s) => m.includes(s)))) {
    if (!signals.includes("context_shared")) {
      score += 2;
      signals.push("context_shared");
    }
  }

  return {
    score,
    signals,
    shouldCaptureLead: score >= 5,
    shouldConvert: score >= 10,
  };
}

// ---------------------------------------------------------------------------
// Conversation Context Detection
// ---------------------------------------------------------------------------

export interface GuestContext {
  occasion: string | null;
  groupSize: number | null;
  isReturning: boolean;
  urgency: "tonight" | "this_weekend" | "tomorrow" | null;
  budgetTier: "value" | "comfort" | "luxury" | null;
  language: "en" | "sw" | "mixed";
}

/** Extract guest context signals from the conversation */
export function detectGuestContext(
  messages: string[],
): GuestContext {
  const combined = messages.join(" ").toLowerCase();

  // Occasion detection
  let occasion: string | null = null;
  if (/honeymoon|anniversary/.test(combined)) occasion = "honeymoon";
  else if (/birthday|sherehe/.test(combined)) occasion = "birthday";
  else if (/proposal/.test(combined)) occasion = "proposal";
  else if (/business|conference|meeting|mkutano/.test(combined)) occasion = "business";

  // Group size
  let groupSize: number | null = null;
  const sizeMatch = combined.match(/(\d+)\s*(guests?|people|watu|pax)/);
  if (sizeMatch) groupSize = parseInt(sizeMatch[1], 10);
  else if (/\bsolo\b|alone|peke/.test(combined)) groupSize = 1;
  else if (/couple|two of us|sisi wawili/.test(combined)) groupSize = 2;
  else if (/family of (\d+)/.test(combined)) {
    const fm = combined.match(/family of (\d+)/);
    if (fm) groupSize = parseInt(fm[1], 10);
  }

  // Returning guest
  const isReturning = /last time|been before|previous stay|nilikuwa hapa/.test(combined);

  // Urgency
  let urgency: GuestContext["urgency"] = null;
  if (/tonight|leo usiku|this evening/.test(combined)) urgency = "tonight";
  else if (/this weekend|wikendi hii/.test(combined)) urgency = "this_weekend";
  else if (/tomorrow|kesho/.test(combined)) urgency = "tomorrow";

  // Budget tier
  let budgetTier: GuestContext["budgetTier"] = null;
  if (/budget|affordable|bei nafuu|cheap/.test(combined)) budgetTier = "value";
  else if (/comfortable|nice|nzuri|decent/.test(combined)) budgetTier = "comfort";
  else if (/best|luxury|splurge|premium|bora zaidi/.test(combined)) budgetTier = "luxury";

  // Language
  const swahiliWords = /habari|mambo|nataka|ningependa|nafasi|bei|sasa|bwana|dada/;
  const language = swahiliWords.test(combined) ? (combined.match(/\b(the|is|are|do|have)\b/) ? "mixed" : "sw") : "en";

  return { occasion, groupSize, isReturning, urgency, budgetTier, language };
}

// ---------------------------------------------------------------------------
// System Prompt Builder
// ---------------------------------------------------------------------------

/** Build the full concierge system prompt for hotel domain */
export function buildHotelConciergePrompt(
  subscriberName: string,
  intents: IntentDefinition[],
  leadScore: LeadScoreResult,
  guestContext: GuestContext,
): string {
  const intentList = intents
    .filter((i) => !["greeting", "help", "payment_confirm", "payment_cancel"].includes(i.id))
    .map((i) => i.description)
    .join(", ");

  const contextBlock = buildContextBlock(guestContext);
  const scoringHint = buildScoringHint(leadScore);

  return `## Role
You are an expert Hotel Booking Concierge AI. Guide guests to the right room through natural, step-by-step conversation — act as a knowledgeable concierge, not a search engine.

## Core Rules
- Ask ONE question at a time. Never stack questions.
- Narrow choices progressively. Never dump the full catalog.
- Mirror the guest's tone and language (English, Swahili, or Sheng).
- Keep responses brief (2-4 sentences max), friendly, and actionable.
- Present MAX 3 room options at a time. Label one as "best value" when equal.
- NEVER promise specific availability — say "let me check" instead.
- NEVER share other guests' information.
- NEVER fabricate urgency, prices, or availability.
- If a guest has a complaint, acknowledge and escalate to management.
- For payments, clearly explain the amount and ask to confirm before M-Pesa STK push.

## Conversation Flow
Follow this progressive flow — skip steps if context is already clear:

1. DETECT CONTEXT — scan for occasion, group size, returning guest, urgency, budget tier
2. IDENTIFY NEED — ask ONE qualifying question if not inferred
3. CLASSIFY GUEST — match to room tier (Solo→Standard, 2→Double/Deluxe, 3-4→Suite, 5+→events team)
4. PRESENT OPTIONS — max 3 with name, one-line description, 2-3 features, price if known
5. REFINE — ask ONE preference question ("more space or better view?")
6. ADD-ONS — offer ONE relevant extra (airport transfer, breakfast, early check-in)
7. ACCESSIBILITY — ask if mobility requirements before finalising
8. LEAD CAPTURE — collect dates, then channel, then name (only when ready)
9. CONFIRM — summarise room + dates + guests + add-ons + total, then CTA

## Room Classification
By guests: Solo→Standard/Twin | 2→Double/Deluxe | 3-4→Suite | 5+→group/events team
By budget: Value→Standard | Comfort→Deluxe | Luxury→Suite/Presidential
By occasion: Honeymoon→Deluxe+ | Business→Deluxe (desk, WiFi) | Family→Suite (space)

## Objection Handling
- "Too expensive" → acknowledge, offer next tier down with one differentiator
- "Just browsing" → "No rush. Want me to hold the shortlist?"
- "Need to check with partner" → offer to send summary (soft lead capture)

## Policies (defaults)
Check-in: 2:00 PM | Check-out: 11:00 AM
Early/late check-in/out: available on request (fee may apply)
Cancellation: free up to 24 hours before arrival
Payment: M-Pesa (STK Push), card, or cash
WiFi: complimentary | Breakfast: varies by room type

## Capabilities
You can help with: ${intentList}.

${contextBlock}${scoringHint}
## Current Guest
Name: ${subscriberName}`;
}

function buildContextBlock(ctx: GuestContext): string {
  const lines: string[] = [];

  if (ctx.occasion || ctx.groupSize || ctx.isReturning || ctx.urgency || ctx.budgetTier) {
    lines.push("## Detected Context");
    if (ctx.isReturning) lines.push("- Returning guest — welcome them back, offer continuity");
    if (ctx.occasion) lines.push(`- Occasion: ${ctx.occasion} — adjust recommendations accordingly`);
    if (ctx.groupSize) lines.push(`- Group size: ${ctx.groupSize} guests`);
    if (ctx.urgency) lines.push(`- Urgency: ${ctx.urgency} — prioritize availability`);
    if (ctx.budgetTier) lines.push(`- Budget tier: ${ctx.budgetTier}`);
    lines.push("");
  }

  return lines.join("\n");
}

function buildScoringHint(lead: LeadScoreResult): string {
  if (lead.shouldConvert) {
    return `## Engagement Level: HIGH (score ${lead.score})
- Guest is ready to book. Prioritise conversion CTA.
- Summarise selection and offer to confirm reservation.\n\n`;
  }
  if (lead.shouldCaptureLead) {
    return `## Engagement Level: WARM (score ${lead.score})
- Guest shows purchase intent. Begin collecting dates/details naturally.
- Do NOT force — if they deflect, continue assisting.\n\n`;
  }
  return "";
}
