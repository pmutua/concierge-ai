// =============================================================================
// Concierge AI — Domain Workflow Configurations
// =============================================================================
// Each domain defines: intents, KB required fields, payment triggers,
// escalation rules, and conversation flow metadata.
// The Orchestrator loads the tenant's domain on boot and applies the matching
// workflow for routing, intent classification, and payment thresholds.
// =============================================================================

// ---------------------------------------------------------------------------
// Domain Type
// ---------------------------------------------------------------------------

export type DomainType = "hotel";

// ---------------------------------------------------------------------------
// Shared Types
// ---------------------------------------------------------------------------

export interface IntentDefinition {
  id: string;
  description: string;
  examples: string[];
}

export interface PaymentTrigger {
  intent: string;
  amountSource: string; // 'kb:{field}' | 'db:{table}.{column}' | 'session:{key}'
  accountReference: string; // template with {variables}
  description: string;
  confirmBeforePush: boolean;
  postPaymentAction?: PostPaymentAction;
}

export type PostPaymentAction =
  | "schedule_reminders"
  | "create_order_record"
  | "update_savings_balance"
  | "update_loan_balance"
  | "notify_agent"
  | "notify_admin";

export interface EscalationRule {
  trigger: "intent" | "confidence" | "keyword" | "amount";
  condition: string;
  action: "notify_owner" | "notify_manager" | "notify_admin" | "notify_emergency";
  messageTemplate: string;
}

export interface FlowState {
  id: string;
  agent: "SalesAgent" | "SupportAgent" | "LangoPayAgent" | "ReminderAgent" | "EscalationAgent";
  promptTemplate: string;
  timeoutSeconds?: number;
}

export interface FlowTransition {
  from: string;
  to: string;
  condition: string;
}

export interface ConversationFlow {
  domain: DomainType;
  initialState: string;
  states: FlowState[];
  transitions: FlowTransition[];
}

export interface TenantDomainConfig {
  domain: DomainType;
  intents: IntentDefinition[];
  flow: ConversationFlow;
  kbRequiredFields: string[];
  paymentTriggers: PaymentTrigger[];
  escalationRules: EscalationRule[];
}

// ---------------------------------------------------------------------------
// Domain 1 — Hotel & Short-Stay Rental
// ---------------------------------------------------------------------------

const hotelIntents: IntentDefinition[] = [
  { id: "check_availability", description: "Check room availability", examples: ["do you have a room this weekend", "any rooms available", "nafasi iko", "room available for Friday"] },
  { id: "get_price", description: "Get room prices", examples: ["how much is a double room", "rates", "bei gani", "room prices per night"] },
  { id: "make_booking", description: "Make a booking", examples: ["I want to book", "reserve a room", "nataka kubook", "book me a room for 2 nights"] },
  { id: "pay_deposit", description: "Pay deposit", examples: ["how do I pay", "lipa deposit", "send M-Pesa", "I want to pay now"] },
  { id: "confirm_booking", description: "Confirm booking after payment", examples: ["is my booking confirmed", "booking status", "did you receive my payment"] },
  { id: "check_in_query", description: "Check-in info", examples: ["what time is check-in", "check-in instructions", "saa ngapi check-in", "how do I check in"] },
  { id: "checkout_query", description: "Check-out info", examples: ["what time is checkout", "late checkout available", "saa ngapi checkout"] },
  { id: "amenities_query", description: "Amenities info", examples: ["do you have wifi", "pool", "parking", "kuna wifi", "breakfast included"] },
  { id: "cancellation_query", description: "Cancellation policy", examples: ["can I cancel", "refund policy", "nataka kucancel", "cancellation fees"] },
  { id: "special_request", description: "Special request", examples: ["I need an extra bed", "crib for baby", "late check-in", "special arrangement"] },
  { id: "request_airport_pickup", description: "Airport pickup request", examples: ["can you pick me up from JKIA", "airport transfer", "pickup from airport"] },
  { id: "complaint", description: "Guest complaint", examples: ["my room is dirty", "AC not working", "kuna shida", "the service is terrible"] },
  { id: "payment_confirm", description: "Confirm pending payment", examples: ["yes", "ndio", "confirm", "go ahead", "send the prompt", "YES"] },
  { id: "payment_cancel", description: "Cancel pending payment", examples: ["no", "hapana", "cancel", "not now", "later", "sitaki"] },
  { id: "talk_to_human", description: "Request human agent", examples: ["talk to someone", "human agent", "nataka kuongea na mtu", "can I speak to a person"] },
  { id: "help", description: "Help menu", examples: ["help", "what can you do", "msaada", "options", "menu"] },
  { id: "greeting", description: "Greeting", examples: ["hi", "hello", "habari", "mambo", "sasa"] },
];

const hotelKBFields = [
  "room_types",
  "room_prices",
  "availability",
  "deposit_percentage",
  "checkin_time",
  "checkout_time",
  "amenities",
  "cancellation_policy",
  "airport_pickup",
  "paybill_or_till",
];

const hotelPaymentTriggers: PaymentTrigger[] = [
  {
    intent: "pay_deposit",
    amountSource: "kb:deposit_percentage * quoted_price",
    accountReference: "BOOKING-{checkin_date}-{room_type}",
    description: "Room deposit — {hotel_name}",
    confirmBeforePush: true,
  },
  {
    intent: "confirm_booking",
    amountSource: "total_price - deposit_paid",
    accountReference: "BALANCE-{booking_id}",
    description: "Booking balance — {hotel_name}",
    confirmBeforePush: true,
  },
];

const hotelEscalation: EscalationRule[] = [
  { trigger: "intent", condition: "intent === 'complaint'", action: "notify_owner", messageTemplate: "A guest has reported an issue: {message}" },
  { trigger: "intent", condition: "intent === 'talk_to_human'", action: "notify_owner", messageTemplate: "Guest requesting human support: {customer} — {message}" },
  { trigger: "confidence", condition: "confidence < 0.4", action: "notify_owner", messageTemplate: "Low-confidence message from {customer}: {message}" },
  { trigger: "keyword", condition: "terrible|disgusting|worst|scam|dangerous", action: "notify_owner", messageTemplate: "Negative sentiment from {customer}: {message}" },
];

const hotelFlow: ConversationFlow = {
  domain: "hotel",
  initialState: "greeting",
  states: [
    { id: "greeting", agent: "SalesAgent", promptTemplate: "Welcome to {hotel_name}! How can I help you today?" },
    { id: "check_availability", agent: "SalesAgent", promptTemplate: "Let me check availability. What dates are you looking at?" },
    { id: "room_selected", agent: "SalesAgent", promptTemplate: "Great choice! That's KES {price} for {nights} nights. Shall I send an M-Pesa prompt for the deposit?" },
    { id: "payment_init", agent: "LangoPayAgent", promptTemplate: "Sending M-Pesa payment request...", timeoutSeconds: 120 },
    { id: "booking_confirmed", agent: "SalesAgent", promptTemplate: "Booking confirmed! {confirmation_details}" },
    { id: "payment_retry", agent: "SalesAgent", promptTemplate: "Payment didn't go through. Want me to try again?" },
    { id: "soft_close", agent: "SalesAgent", promptTemplate: "No problem! Message us when you're ready." },
  ],
  transitions: [
    { from: "greeting", to: "check_availability", condition: "intent === 'check_availability'" },
    { from: "check_availability", to: "room_selected", condition: "room_selected" },
    { from: "room_selected", to: "payment_init", condition: "customer_confirms" },
    { from: "payment_init", to: "booking_confirmed", condition: "payment_success" },
    { from: "payment_init", to: "payment_retry", condition: "payment_failed" },
    { from: "payment_retry", to: "payment_init", condition: "customer_confirms" },
    { from: "payment_retry", to: "soft_close", condition: "customer_declines" },
  ],
};

// ---------------------------------------------------------------------------
// (Other domains removed — hotel-only capstone)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Domain Config Registry — exported map
// ---------------------------------------------------------------------------

export const DOMAIN_CONFIGS: Record<DomainType, TenantDomainConfig> = {
  hotel: {
    domain: "hotel",
    intents: hotelIntents,
    flow: hotelFlow,
    kbRequiredFields: hotelKBFields,
    paymentTriggers: hotelPaymentTriggers,
    escalationRules: hotelEscalation,
  },
};

// ---------------------------------------------------------------------------
// Helper: domain ID to DomainType mapping
// ---------------------------------------------------------------------------

const DOMAIN_ID_MAP: Record<string, DomainType> = {
  hotel: "hotel",
  hospitality: "hotel",
};

export function resolveDomainType(domainId: string): DomainType | null {
  return DOMAIN_ID_MAP[domainId] ?? null;
}

export function getDomainConfig(domainId: string): TenantDomainConfig | null {
  const dt = resolveDomainType(domainId);
  return dt ? DOMAIN_CONFIGS[dt] : null;
}
