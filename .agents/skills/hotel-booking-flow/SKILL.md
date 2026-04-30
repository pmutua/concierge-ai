---
name: hotel-booking-flow
description: End-to-end hotel room booking workflow — from availability check through M-Pesa payment to receipt generation. Use when implementing or modifying the booking pipeline.
---

# Hotel Booking Flow Skill

Reusable workflow for implementing hotel booking features in Concierge AI.

## Flow Steps

```
1. Guest sends message (WhatsApp/Telegram/Web)
2. Swahili NLU parses intent → "check_availability"
3. Orchestrator queries D1 for available rooms (date range + guest count)
4. AI formats room options with KES prices
5. Guest selects room → intent: "make_booking"
6. Orchestrator creates provisional booking in D1
7. AI initiates M-Pesa STK Push via A2A protocol
8. Guest confirms on phone (enters M-Pesa PIN)
9. Daraja callback → payment confirmed
10. Booking status: confirmed, receipt generated
11. Guest receives receipt via channel
```

## Key Files

| Step | File | Function |
|------|------|----------|
| NLU | `packages/worker/src/features/swahili-intent.ts` | `parseSwahiliIntent()` |
| Orchestrator | `packages/worker/src/orchestrator/do.ts` | `handleInbound()` |
| Booking DB | `packages/worker/migrations/` | `bookings` table |
| M-Pesa | `packages/worker/src/features/mpesa-tracker.ts` | `initiateStkPush()` |
| Receipt | `packages/worker/src/features/receipt-generator.ts` | `generateReceipt()` |
| Callback | `packages/worker/src/routes/webhooks.ts` | Daraja POST handler |

## Database Schema (bookings table)

```sql
CREATE TABLE bookings (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  subscriber_id TEXT NOT NULL,
  room_type TEXT NOT NULL,
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  amount_kes INTEGER NOT NULL,
  status TEXT DEFAULT 'provisional',  -- provisional | confirmed | cancelled
  payment_ref TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
```

## Implementation Pattern

```typescript
// Route handler (thin — delegates to orchestrator)
app.post("/api/chat/:tenantSlug", async (c) => {
  const { message, sessionId } = await c.req.json();
  const doId = c.env.DOMAIN_ORCHESTRATOR.idFromName(`${tenantId}:${sessionId}`);
  const stub = c.env.DOMAIN_ORCHESTRATOR.get(doId);
  return stub.fetch(request);
});

// Orchestrator handles booking intent
async function handleBookingIntent(message: string, context: ConversationContext) {
  const rooms = await queryAvailableRooms(env.PLATFORM_DB, tenantId, dates);
  if (rooms.length === 0) return "Pole, hakuna chumba available kwa tarehe hizo.";
  return formatRoomOptions(rooms); // KES prices, room types
}
```

## M-Pesa STK Push Pattern

```typescript
// Initiate payment (NEVER store PIN, NEVER log credentials)
async function initiateStkPush(params: {
  phone: string;       // +254700000000 format
  amount: number;      // KES integer
  bookingRef: string;  // Reference for callback matching
  tenantId: string;    // Always include for isolation
}) {
  // Delegates to LangoPay A2A — no direct Daraja calls
  return a2aClient.invoke("payment.stk_push", params);
}
```

## Testing Pattern

```typescript
describe("hotel booking flow", () => {
  it("returns available rooms for valid date range", async () => { /* ... */ });
  it("creates provisional booking on room selection", async () => { /* ... */ });
  it("initiates STK push with correct amount", async () => { /* ... */ });
  it("confirms booking when payment callback succeeds", async () => { /* ... */ });
  it("cancels booking after 15min payment timeout", async () => { /* ... */ });
});
```

## Constraints

- Every DB query MUST include `WHERE tenant_id = ?`
- Amount always in KES (integer, no decimals)
- Phone format: `+254XXXXXXXXX`
- Booking timeout: 15 minutes (provisional → cancelled if unpaid)
- Never expose M-Pesa credentials in logs or responses

## Post-Payment: Reconciliation

After payment completes, the autonomous reconciliation agent (cron every 5 min) verifies:

```
1. Fetch unreconciled "completed" payments from D1
2. For each payment, find matching booking by tenant_id + amount + ±10min window
3. If match found → mark reconciled, link payment to booking
4. If no match → create dispute in reconciliation_disputes table
5. Owner resolves disputes via Payments page (Match / Write Off buttons)
```

Key files:
- `packages/worker/src/features/reconciliation-agent.ts` — Cron handler
- `packages/ui/src/pages/Payments.tsx` → `ReconciliationSection` component
- API: `GET /admin/tenants/:id/reconciliation/summary`
- API: `GET /admin/tenants/:id/reconciliation/disputes?status=open`
- API: `POST /admin/tenants/:id/reconciliation/disputes/:disputeId/resolve`

## Dashboard Integration

After booking + payment:
- SSE event emitted via event-bridge → Dashboard + LiveActivity page update in real-time
- SSE hook (`packages/ui/src/hooks/use-sse.ts`) auto-reconnects on network errors
- Reconciliation disputes appear in Payments page with Match/Write Off actions
