// =============================================================================
// Kynes — Domain Workflow Configurations
// =============================================================================
// Each domain defines: intents, KB required fields, payment triggers,
// escalation rules, and conversation flow metadata.
// The Orchestrator loads the tenant's domain on boot and applies the matching
// workflow for routing, intent classification, and payment thresholds.
// =============================================================================

// ---------------------------------------------------------------------------
// Domain Type
// ---------------------------------------------------------------------------

export type DomainType =
  | "hotel"
  | "clinic"
  | "real_estate"
  | "landlord"
  | "retail";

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
// Domain 2 — Clinic & Private Practice
// ---------------------------------------------------------------------------

const clinicIntents: IntentDefinition[] = [
  { id: "book_appointment", description: "Book appointment", examples: ["I want to see a doctor", "book appointment", "nataka kuona daktari", "schedule a visit"] },
  { id: "get_services", description: "List services", examples: ["what services do you offer", "treatments available", "huduma gani", "what do you treat"] },
  { id: "get_price", description: "Get prices", examples: ["how much is a consultation", "fees", "bei gani", "cost of checkup"] },
  { id: "pay_appointment_fee", description: "Pay appointment fee", examples: ["how do I pay", "lipa fee", "send M-Pesa", "pay for appointment"] },
  { id: "check_doctor_available", description: "Doctor availability", examples: ["is Dr. Kamau available Monday", "doctor schedule", "daktari yuko", "when is the doctor free"] },
  { id: "get_directions", description: "Location/directions", examples: ["where are you located", "directions", "mahali gani", "how do I get there"] },
  { id: "cancel_appointment", description: "Cancel appointment", examples: ["I need to cancel", "cancel my booking", "sitakuja", "cancel my appointment"] },
  { id: "reschedule", description: "Reschedule appointment", examples: ["can I change my time", "reschedule", "badilisha time", "move my appointment"] },
  { id: "lab_results_query", description: "Lab results inquiry", examples: ["are my results ready", "lab results", "matokeo yangu", "when will I get my results"] },
  { id: "prescription_query", description: "Prescription inquiry", examples: ["can I get a refill", "prescription", "dawa yangu", "renew my prescription"] },
  { id: "insurance_query", description: "Insurance/NHIF inquiry", examples: ["do you accept NHIF", "insurance accepted", "NHIF inawork", "which insurance do you take"] },
  { id: "follow_up", description: "Follow-up appointment", examples: ["I need a follow up", "when should I come back", "follow up visit", "doctor said come back"] },
  { id: "emergency", description: "Emergency", examples: ["I need urgent help", "emergency", "dharura", "it's an emergency"] },
  { id: "payment_confirm", description: "Confirm pending payment", examples: ["yes", "ndio", "confirm", "go ahead", "send the prompt"] },
  { id: "payment_cancel", description: "Cancel pending payment", examples: ["no", "hapana", "cancel", "not now", "later"] },
  { id: "talk_to_human", description: "Request human agent", examples: ["talk to someone", "human agent", "nataka kuongea na mtu", "speak to receptionist"] },
  { id: "help", description: "Help menu", examples: ["help", "what can you do", "msaada", "options"] },
  { id: "greeting", description: "Greeting", examples: ["hi", "hello", "habari", "mambo"] },
];

const clinicKBFields = [
  "services",
  "consultation_fees",
  "doctors",
  "availability_schedule",
  "location",
  "cancellation_policy",
  "emergency_contact",
  "paybill_or_till",
];

const clinicPaymentTriggers: PaymentTrigger[] = [
  {
    intent: "pay_appointment_fee",
    amountSource: "kb:consultation_fees[selected_service]",
    accountReference: "APPT-{date}-{doctor_code}",
    description: "Appointment fee — {clinic_name}",
    confirmBeforePush: true,
    postPaymentAction: "schedule_reminders",
  },
];

const clinicEscalation: EscalationRule[] = [
  { trigger: "intent", condition: "intent === 'emergency'", action: "notify_emergency", messageTemplate: "URGENT: Customer needs emergency help. Contact: {phone}" },
  { trigger: "intent", condition: "intent === 'lab_results_query'", action: "notify_admin", messageTemplate: "Patient asking about lab results: {message}" },
  { trigger: "intent", condition: "intent === 'prescription_query'", action: "notify_admin", messageTemplate: "Patient asking about prescription: {message}" },
  { trigger: "intent", condition: "intent === 'talk_to_human'", action: "notify_owner", messageTemplate: "Patient requesting human support: {customer} — {message}" },
  { trigger: "confidence", condition: "confidence < 0.4", action: "notify_owner", messageTemplate: "Low-confidence message from {customer}: {message}" },
  { trigger: "keyword", condition: "dying|blood|unconscious|accident|chest pain|can't breathe", action: "notify_emergency", messageTemplate: "URGENT keyword detected from {customer}: {message}" },
];

const clinicFlow: ConversationFlow = {
  domain: "clinic",
  initialState: "greeting",
  states: [
    { id: "greeting", agent: "SalesAgent", promptTemplate: "Hello! Welcome to {clinic_name}. Are you booking an appointment or do you have a question?" },
    { id: "service_selection", agent: "SupportAgent", promptTemplate: "Which service do you need?" },
    { id: "doctor_selection", agent: "SupportAgent", promptTemplate: "Which doctor would you prefer?" },
    { id: "slot_selection", agent: "SupportAgent", promptTemplate: "What date and time works for you?" },
    { id: "slot_confirmed", agent: "SalesAgent", promptTemplate: "{service} with {doctor} on {date} at {time}. Fee: KES {amount}. Shall I send M-Pesa prompt to secure your slot?" },
    { id: "payment_init", agent: "LangoPayAgent", promptTemplate: "Sending M-Pesa payment request...", timeoutSeconds: 120 },
    { id: "appointment_confirmed", agent: "SalesAgent", promptTemplate: "Appointment confirmed! {details}" },
    { id: "payment_retry", agent: "SalesAgent", promptTemplate: "Payment didn't go through. Want me to try again?", timeoutSeconds: 60 },
  ],
  transitions: [
    { from: "greeting", to: "service_selection", condition: "intent === 'book_appointment'" },
    { from: "service_selection", to: "doctor_selection", condition: "service_selected" },
    { from: "doctor_selection", to: "slot_selection", condition: "doctor_selected" },
    { from: "slot_selection", to: "slot_confirmed", condition: "slot_available" },
    { from: "slot_confirmed", to: "payment_init", condition: "customer_confirms" },
    { from: "payment_init", to: "appointment_confirmed", condition: "payment_success" },
    { from: "payment_init", to: "payment_retry", condition: "payment_failed" },
    { from: "payment_retry", to: "payment_init", condition: "customer_confirms" },
  ],
};

// ---------------------------------------------------------------------------
// Domain 3 — Real Estate Agent
// ---------------------------------------------------------------------------

const realEstateIntents: IntentDefinition[] = [
  { id: "browse_listings", description: "Browse properties", examples: ["show me available properties", "what properties do you have", "tafuta nyumba", "show me 3 bedrooms"] },
  { id: "property_details", description: "Property details", examples: ["tell me more about the 3-bed in Westlands", "details about property", "nipatie details", "what are the features"] },
  { id: "get_price", description: "Get price", examples: ["how much is the apartment in Kilimani", "price", "bei gani", "how much does it cost"] },
  { id: "book_viewing", description: "Book viewing", examples: ["I want to view a property", "schedule a viewing", "nataka kuona nyumba", "can I visit"] },
  { id: "pay_viewing_fee", description: "Pay viewing fee", examples: ["pay viewing fee", "lipa viewing", "send M-Pesa for viewing"] },
  { id: "pay_holding_deposit", description: "Pay holding deposit", examples: ["I want to hold this property", "deposit", "lipa deposit", "reserve this property"] },
  { id: "rental_inquiry", description: "Rent vs sale", examples: ["is this for rent or sale", "rental", "kupanga ama kununua", "rent or buy"] },
  { id: "mortgage_inquiry", description: "Mortgage info", examples: ["do you work with banks", "mortgage options", "loan options", "financing available"] },
  { id: "neighborhood_query", description: "Area information", examples: ["what's the area like", "neighborhood", "eneo liko aje", "is the area safe"] },
  { id: "availability_query", description: "Check availability", examples: ["is this still available", "still on market", "bado iko", "is it taken"] },
  { id: "negotiate_price", description: "Price negotiation", examples: ["can you lower the price", "best price", "punguza bei", "is the price negotiable"] },
  { id: "payment_confirm", description: "Confirm pending payment", examples: ["yes", "ndio", "confirm", "go ahead", "send the prompt"] },
  { id: "payment_cancel", description: "Cancel pending payment", examples: ["no", "hapana", "cancel", "not now", "later"] },
  { id: "talk_to_human", description: "Request human agent", examples: ["talk to the agent", "human agent", "nataka kuongea na agent", "speak to someone"] },
  { id: "help", description: "Help menu", examples: ["help", "what can you do", "msaada", "options"] },
  { id: "greeting", description: "Greeting", examples: ["hi", "hello", "habari"] },
];

const realEstateKBFields = [
  "listings",
  "property_descriptions",
  "viewing_fee",
  "holding_deposit",
  "agent_availability",
  "neighborhoods",
  "mortgage_partners",
  "agent_contact",
];

const realEstatePaymentTriggers: PaymentTrigger[] = [
  {
    intent: "pay_viewing_fee",
    amountSource: "kb:viewing_fee",
    accountReference: "VIEWING-{property_id}-{date}",
    description: "Property viewing fee",
    confirmBeforePush: true,
  },
  {
    intent: "pay_holding_deposit",
    amountSource: "kb:holding_deposit",
    accountReference: "HOLD-{property_id}",
    description: "Holding deposit — {property_address}",
    confirmBeforePush: true,
    postPaymentAction: "notify_agent",
  },
];

const realEstateEscalation: EscalationRule[] = [
  { trigger: "keyword", condition: "sell|selling|I want to sell", action: "notify_owner", messageTemplate: "Seller inquiry from {customer}: {message}" },
  { trigger: "intent", condition: "intent === 'negotiate_price'", action: "notify_owner", messageTemplate: "Price negotiation from {customer}: {message}" },
  { trigger: "intent", condition: "intent === 'talk_to_human'", action: "notify_owner", messageTemplate: "Client requesting human agent: {customer} — {message}" },
  { trigger: "confidence", condition: "confidence < 0.4", action: "notify_owner", messageTemplate: "Low-confidence message from {customer}: {message}" },
  { trigger: "keyword", condition: "scam|fraud|fake|cheat", action: "notify_owner", messageTemplate: "Negative sentiment from {customer}: {message}" },
];

const realEstateFlow: ConversationFlow = {
  domain: "real_estate",
  initialState: "greeting",
  states: [
    { id: "greeting", agent: "SalesAgent", promptTemplate: "Hello! Looking to buy, rent, or sell?" },
    { id: "listings_shown", agent: "SupportAgent", promptTemplate: "Here are properties matching your criteria..." },
    { id: "property_details", agent: "SupportAgent", promptTemplate: "Property details: {details}" },
    { id: "viewing_booking", agent: "SalesAgent", promptTemplate: "What day works for you?" },
    { id: "payment_init_viewing", agent: "LangoPayAgent", promptTemplate: "Sending M-Pesa payment for viewing fee...", timeoutSeconds: 120 },
    { id: "viewing_confirmed", agent: "SalesAgent", promptTemplate: "Viewing confirmed! {details}" },
    { id: "payment_init_deposit", agent: "LangoPayAgent", promptTemplate: "Sending M-Pesa payment for holding deposit...", timeoutSeconds: 120 },
    { id: "property_held", agent: "SalesAgent", promptTemplate: "Property held! The agent has been notified." },
  ],
  transitions: [
    { from: "greeting", to: "listings_shown", condition: "intent === 'browse_listings'" },
    { from: "listings_shown", to: "property_details", condition: "property_selected" },
    { from: "property_details", to: "viewing_booking", condition: "intent === 'book_viewing'" },
    { from: "viewing_booking", to: "payment_init_viewing", condition: "viewing_fee_required" },
    { from: "payment_init_viewing", to: "viewing_confirmed", condition: "payment_success" },
    { from: "viewing_confirmed", to: "payment_init_deposit", condition: "intent === 'pay_holding_deposit'" },
    { from: "payment_init_deposit", to: "property_held", condition: "payment_success" },
  ],
};

// ---------------------------------------------------------------------------
// Domain 4 — Landlord / Property Manager
// ---------------------------------------------------------------------------

const landlordIntents: IntentDefinition[] = [
  { id: "pay_rent", description: "Pay rent", examples: ["I want to pay rent", "lipa kodi", "PAY", "send rent", "rent payment"] },
  { id: "pay_deposit", description: "Pay security deposit", examples: ["pay deposit", "security deposit", "lipa deposit", "deposit yangu"] },
  { id: "check_balance", description: "Check balance", examples: ["how much do I owe", "balance yangu", "rent balance", "any arrears"] },
  { id: "request_receipt", description: "Request receipt", examples: ["send me my receipt", "receipt", "risiti yangu", "proof of payment"] },
  { id: "maintenance_request", description: "Maintenance request", examples: ["the sink is broken", "maintenance", "repair needed", "kuna shida ya maji", "something is broken"] },
  { id: "lease_query", description: "Lease inquiry", examples: ["when does my lease end", "lease terms", "contract yangu", "lease renewal"] },
  { id: "vacating_notice", description: "Vacating notice", examples: ["I'm moving out", "vacating notice", "nataka kuondoka", "giving notice"] },
  { id: "new_tenant_inquiry", description: "Prospective tenant", examples: ["any vacant units", "available apartments", "kuna nyumba", "looking for a unit"] },
  { id: "complaint", description: "General complaint", examples: ["neighbors are noisy", "parking issue", "jirani kelele", "the place is not clean"] },
  { id: "utility_query", description: "Utility/bills query", examples: ["water bill", "electricity bill", "bill ya maji", "how much is water"] },
  { id: "payment_plan", description: "Request payment plan", examples: ["can I pay in parts", "partial payment", "lipa kidogo kidogo", "I can't pay full rent"] },
  { id: "payment_confirm", description: "Confirm pending payment", examples: ["yes", "ndio", "confirm", "go ahead", "send the prompt"] },
  { id: "payment_cancel", description: "Cancel pending payment", examples: ["no", "hapana", "cancel", "not now", "later"] },
  { id: "talk_to_human", description: "Request human agent", examples: ["talk to the landlord", "human agent", "nataka kuongea na landlord", "speak to someone"] },
  { id: "help", description: "Help menu", examples: ["help", "what can you do", "msaada", "options"] },
  { id: "greeting", description: "Greeting", examples: ["hi", "hello", "habari", "mambo"] },
];

const landlordKBFields = [
  "units",
  "monthly_rent_rates",
  "deposit_amounts",
  "lease_terms",
  "maintenance_sla",
  "notice_period",
  "vacant_units",
  "paybill_or_till",
];

const landlordPaymentTriggers: PaymentTrigger[] = [
  {
    intent: "pay_rent",
    amountSource: "db:tenant_units.monthly_rent",
    accountReference: "RENT-{unit_number}-{month}-{year}",
    description: "Rent payment — Unit {unit_number}",
    confirmBeforePush: false,
  },
  {
    intent: "pay_deposit",
    amountSource: "db:tenant_units.security_deposit",
    accountReference: "DEPOSIT-{unit_number}",
    description: "Security deposit — Unit {unit_number}",
    confirmBeforePush: true,
  },
];

const landlordEscalation: EscalationRule[] = [
  { trigger: "intent", condition: "intent === 'vacating_notice'", action: "notify_owner", messageTemplate: "Tenant vacating notice: Unit {unit}, Tenant: {customer}" },
  { trigger: "intent", condition: "intent === 'maintenance_request'", action: "notify_manager", messageTemplate: "Maintenance request: Unit {unit} — {message}" },
  { trigger: "intent", condition: "intent === 'complaint'", action: "notify_owner", messageTemplate: "Tenant complaint: {customer} — {message}" },
  { trigger: "intent", condition: "intent === 'payment_plan'", action: "notify_owner", messageTemplate: "Tenant requesting payment plan: {customer} — {message}" },
  { trigger: "intent", condition: "intent === 'talk_to_human'", action: "notify_owner", messageTemplate: "Tenant requesting human support: {customer} — {message}" },
  { trigger: "confidence", condition: "confidence < 0.4", action: "notify_owner", messageTemplate: "Low-confidence message from {customer}: {message}" },
  { trigger: "keyword", condition: "leak|flood|fire|break-in|emergency|burst pipe", action: "notify_emergency", messageTemplate: "URGENT property issue from {customer}: {message}" },
];

const landlordFlow: ConversationFlow = {
  domain: "landlord",
  initialState: "greeting",
  states: [
    { id: "greeting", agent: "SalesAgent", promptTemplate: "Hello {tenant_name}! How can I help you today?" },
    { id: "rent_payment", agent: "LangoPayAgent", promptTemplate: "Sending M-Pesa request for KES {amount}...", timeoutSeconds: 120 },
    { id: "rent_confirmed", agent: "SalesAgent", promptTemplate: "Payment received! KES {amount} for {month}. Receipt: {mpesa_receipt}. Thank you!" },
    { id: "balance_check", agent: "SupportAgent", promptTemplate: "Your balance: {balance_details}" },
    { id: "receipt_sent", agent: "SupportAgent", promptTemplate: "Receipt for {month}: KES {amount}, M-Pesa ref {mpesa_receipt}" },
    { id: "maintenance_logged", agent: "SupportAgent", promptTemplate: "Logged! We'll respond within {sla}." },
    { id: "new_tenant_info", agent: "SalesAgent", promptTemplate: "Here are our available units: {units}" },
    { id: "payment_retry", agent: "SalesAgent", promptTemplate: "Payment didn't go through. Please try again or contact us." },
  ],
  transitions: [
    { from: "greeting", to: "rent_payment", condition: "intent === 'pay_rent'" },
    { from: "rent_payment", to: "rent_confirmed", condition: "payment_success" },
    { from: "rent_payment", to: "payment_retry", condition: "payment_failed" },
    { from: "greeting", to: "balance_check", condition: "intent === 'check_balance'" },
    { from: "greeting", to: "receipt_sent", condition: "intent === 'request_receipt'" },
    { from: "greeting", to: "maintenance_logged", condition: "intent === 'maintenance_request'" },
    { from: "greeting", to: "new_tenant_info", condition: "intent === 'new_tenant_inquiry'" },
  ],
};

// ---------------------------------------------------------------------------
// Domain 5 — Retail & WhatsApp Shop
// ---------------------------------------------------------------------------

const retailIntents: IntentDefinition[] = [
  { id: "browse_products", description: "Browse products", examples: ["what do you have", "show me products", "mnauzaje", "show me your catalog"] },
  { id: "product_details", description: "Product details", examples: ["tell me more about X", "details", "nipatie details", "what are the specs"] },
  { id: "check_stock", description: "Check stock", examples: ["is X available", "in stock", "iko", "do you have this in stock"] },
  { id: "get_price", description: "Get price", examples: ["how much is X", "price", "bei gani", "what's the cost"] },
  { id: "place_order", description: "Place order", examples: ["I want to order X", "buy", "nataka kununua", "add to my order"] },
  { id: "pay_order", description: "Pay for order", examples: ["how do I pay", "lipa", "send M-Pesa", "pay now"] },
  { id: "check_order_status", description: "Check order status", examples: ["where is my order", "order status", "order yangu iko wapi", "tracking"] },
  { id: "request_delivery", description: "Request delivery", examples: ["can you deliver to Kiambu", "delivery", "deliver kwangu", "delivery options"] },
  { id: "track_delivery", description: "Track delivery", examples: ["where is my delivery", "delivery status", "imefikaje", "when will it arrive"] },
  { id: "bulk_order_inquiry", description: "Bulk order", examples: ["I want 50 pieces", "wholesale", "jumla", "bulk pricing"] },
  { id: "return_request", description: "Return request", examples: ["I want to return this", "return", "rudisha", "return policy"] },
  { id: "complaint", description: "Product complaint", examples: ["defective product", "wrong item", "bidhaa mbaya", "not what I ordered"] },
  { id: "payment_confirm", description: "Confirm pending payment", examples: ["yes", "ndio", "confirm", "go ahead", "send the prompt"] },
  { id: "payment_cancel", description: "Cancel pending payment", examples: ["no", "hapana", "cancel", "not now", "later"] },
  { id: "talk_to_human", description: "Request human agent", examples: ["talk to someone", "human agent", "nataka kuongea na mtu", "speak to owner"] },
  { id: "help", description: "Help menu", examples: ["help", "what can you do", "msaada", "options"] },
  { id: "greeting", description: "Greeting", examples: ["hi", "hello", "habari", "mambo"] },
];

const retailKBFields = [
  "product_categories",
  "products",
  "stock_levels",
  "delivery_zones",
  "delivery_fees",
  "delivery_eta",
  "return_policy",
  "paybill_or_till",
];

const retailPaymentTriggers: PaymentTrigger[] = [
  {
    intent: "pay_order",
    amountSource: "session:order.total",
    accountReference: "ORDER-{order_id}",
    description: "Order payment — {shop_name}",
    confirmBeforePush: true,
    postPaymentAction: "create_order_record",
  },
];

const retailEscalation: EscalationRule[] = [
  { trigger: "intent", condition: "intent === 'return_request'", action: "notify_owner", messageTemplate: "Return request from {customer}: {message}" },
  { trigger: "intent", condition: "intent === 'bulk_order_inquiry'", action: "notify_owner", messageTemplate: "Bulk order inquiry from {customer}: {message}" },
  { trigger: "intent", condition: "intent === 'complaint'", action: "notify_owner", messageTemplate: "Product complaint from {customer}: {message}" },
  { trigger: "intent", condition: "intent === 'talk_to_human'", action: "notify_owner", messageTemplate: "Customer requesting human support: {customer} — {message}" },
  { trigger: "confidence", condition: "confidence < 0.4", action: "notify_owner", messageTemplate: "Low-confidence message from {customer}: {message}" },
  { trigger: "keyword", condition: "scam|fake|stolen|defective|broken", action: "notify_owner", messageTemplate: "Negative sentiment from {customer}: {message}" },
];

const retailFlow: ConversationFlow = {
  domain: "retail",
  initialState: "greeting",
  states: [
    { id: "greeting", agent: "SalesAgent", promptTemplate: "Hi! Welcome to {shop_name}. What are you looking for today?" },
    { id: "products_shown", agent: "SupportAgent", promptTemplate: "Here's what we have in {category}..." },
    { id: "product_detail", agent: "SupportAgent", promptTemplate: "Product details: {details}" },
    { id: "order_collection", agent: "SalesAgent", promptTemplate: "How many would you like? Delivery or pickup?" },
    { id: "order_summary", agent: "SalesAgent", promptTemplate: "Order summary: {items} — KES {total}. Shall I send M-Pesa prompt?" },
    { id: "payment_init", agent: "LangoPayAgent", promptTemplate: "Sending M-Pesa payment request...", timeoutSeconds: 120 },
    { id: "order_confirmed", agent: "SalesAgent", promptTemplate: "Order confirmed! {order_id}. Estimated delivery: {eta}" },
    { id: "payment_retry", agent: "SalesAgent", promptTemplate: "Payment didn't go through. Want me to try again?" },
  ],
  transitions: [
    { from: "greeting", to: "products_shown", condition: "intent === 'browse_products'" },
    { from: "products_shown", to: "product_detail", condition: "product_selected" },
    { from: "product_detail", to: "order_collection", condition: "intent === 'place_order'" },
    { from: "order_collection", to: "order_summary", condition: "order_details_complete" },
    { from: "order_summary", to: "payment_init", condition: "customer_confirms" },
    { from: "payment_init", to: "order_confirmed", condition: "payment_success" },
    { from: "payment_init", to: "payment_retry", condition: "payment_failed" },
    { from: "payment_retry", to: "payment_init", condition: "customer_confirms" },
  ],
};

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
  clinic: {
    domain: "clinic",
    intents: clinicIntents,
    flow: clinicFlow,
    kbRequiredFields: clinicKBFields,
    paymentTriggers: clinicPaymentTriggers,
    escalationRules: clinicEscalation,
  },
  real_estate: {
    domain: "real_estate",
    intents: realEstateIntents,
    flow: realEstateFlow,
    kbRequiredFields: realEstateKBFields,
    paymentTriggers: realEstatePaymentTriggers,
    escalationRules: realEstateEscalation,
  },
  landlord: {
    domain: "landlord",
    intents: landlordIntents,
    flow: landlordFlow,
    kbRequiredFields: landlordKBFields,
    paymentTriggers: landlordPaymentTriggers,
    escalationRules: landlordEscalation,
  },
  retail: {
    domain: "retail",
    intents: retailIntents,
    flow: retailFlow,
    kbRequiredFields: retailKBFields,
    paymentTriggers: retailPaymentTriggers,
    escalationRules: retailEscalation,
  },
};

// ---------------------------------------------------------------------------
// Helper: domain ID to DomainType mapping
// ---------------------------------------------------------------------------

const DOMAIN_ID_MAP: Record<string, DomainType> = {
  hotel: "hotel",
  hospitality: "hotel",
  clinic: "clinic",
  healthcare: "clinic",
  real_estate: "real_estate",
  "real-estate": "real_estate",
  landlord: "landlord",
  retail: "retail",
};

export function resolveDomainType(domainId: string): DomainType | null {
  return DOMAIN_ID_MAP[domainId] ?? null;
}

export function getDomainConfig(domainId: string): TenantDomainConfig | null {
  const dt = resolveDomainType(domainId);
  return dt ? DOMAIN_CONFIGS[dt] : null;
}
