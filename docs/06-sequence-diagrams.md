# Concierge AI — Sequence Diagrams

Version: 1.0
Date: March 2026
Purpose: Implementation-focused sequence flows for channels, auth, payments, and failure handling.

> **Architecture Note:** These diagrams show `DA (Concierge Domain Agent)` as a single participant for clarity. In the current two-DO implementation, `DA` represents the `DomainOrchestratorDO`, which first resolves subscriber identity and then dispatches to a `WorkflowSubAgentDO` via a **DO stub method call** (`stub.initialize()`). The `WorkflowSubAgentDO` is the actual A2A caller for payment steps. The dispatch layer is collapsed in these diagrams to keep flows readable. See `03-worker-runtime-design.md §6` for the full runtime model.

## Diagram 1: WhatsApp Happy Path (C2B STK Push)

```mermaid
sequenceDiagram
    autonumber
    participant U as User (WhatsApp)
    participant WA as WhatsApp Cloud API
    participant IG as Concierge Ingress Worker
    participant DA as Concierge Domain Agent (DO)
    participant A2A as LangoPay A2A Server
    participant DRJ as Daraja API
    participant MP as M-Pesa Core

    U->>WA: "Pay KES 9,000 for booking BK-2026-0342"
    WA->>IG: Webhook (signed)
    IG->>IG: Verify webhook signature
    IG->>DA: Route to tenant/domain agent
    DA->>U: Confirm amount, paybill, reference
    U->>WA: "Yes, proceed"
    WA->>IG: Signed webhook
    IG->>DA: Forward confirmation

    DA->>A2A: A2A message/send (tenant scope, metadata)
    A2A->>A2A: Validate scope + policy + risk
    A2A->>DRJ: OAuth token (cache if needed)
    DRJ-->>A2A: Access token
    A2A->>DRJ: STK Push request
    DRJ->>MP: Trigger STK prompt
    MP-->>U: PIN prompt on SIM toolkit

    U->>MP: Enter PIN on phone (outside chat)
    MP-->>DRJ: Payment result
    DRJ-->>A2A: Callback (CheckoutRequestID, ResultCode)
    A2A->>A2A: Idempotency + state transition + audit log
    A2A-->>DA: SSE updates + terminal result
    DA-->>IG: Final user message payload
    IG-->>WA: Channel response
    WA-->>U: "Payment confirmed. Receipt: MXY123ABC"
```

## Diagram 2: Telegram Happy Path

```mermaid
sequenceDiagram
    autonumber
    participant U as User (Telegram)
    participant TG as Telegram API
    participant IG as Concierge Ingress Worker
    participant DA as Concierge Domain Agent
    participant A2A as LangoPay A2A Server
    participant DRJ as Daraja API

    U->>TG: Payment instruction
    TG->>IG: Webhook event
    IG->>IG: Validate bot token/webhook source
    IG->>DA: Route by tenant/domain
    DA->>U: Explicit confirmation prompt
    U->>TG: Confirm
    TG->>IG: Confirmation webhook
    IG->>DA: Forward confirmation
    DA->>A2A: Scoped A2A payment task
    A2A->>DRJ: STK Push
    DRJ-->>A2A: Callback
    A2A-->>DA: Status stream + result
    DA-->>U: Receipt + domain outcome
```

## Diagram 3: USSD Flow (Constrained UX)

```mermaid
sequenceDiagram
    autonumber
    participant U as User (USSD)
    participant USSD as USSD Gateway
    participant IG as Concierge Ingress Worker
    participant DA as Concierge Domain Agent
    participant A2A as LangoPay A2A Server
    participant DRJ as Daraja API

    U->>USSD: Dial code and choose payment menu
    USSD->>IG: Session request (MSISDN + sessionId)
    IG->>DA: Route with USSD context
    DA-->>USSD: Screen 1: amount/target input
    U->>USSD: Enter amount/target
    USSD->>DA: Forward inputs
    DA-->>USSD: Screen 2: confirmation
    U->>USSD: Confirm
    USSD->>DA: Confirmed
    DA->>A2A: Create payment task
    A2A->>DRJ: STK Push to same MSISDN
    DRJ-->>A2A: Callback
    A2A-->>DA: Success/Fail
    DA-->>USSD: Terminal message + reference
```

## Diagram 4: Web Flow with Step-Up Auth for Admin Actions

```mermaid
sequenceDiagram
    autonumber
    participant U as Tenant Admin (Web)
    participant FE as Web Frontend
    participant API as Concierge API Worker
    participant IAM as Auth Service
    participant DA as Domain Agent
    participant A2A as LangoPay A2A Server

    U->>FE: Login
    FE->>IAM: Authenticate (OTP/passkey/session)
    IAM-->>FE: Access token
    U->>FE: Initiate payout policy change
    FE->>API: Request with token
    API->>API: Check RBAC + requires step-up
    API-->>FE: Step-up challenge required
    U->>FE: Complete step-up
    FE->>IAM: Step-up verification
    IAM-->>FE: Elevated token
    FE->>API: Retry change with elevated token
    API->>API: Authorize + audit
    API-->>FE: Success

    U->>FE: Trigger approved payment
    FE->>DA: Payment intent
    DA->>A2A: Scoped payment request
    A2A-->>DA: Status + receipt
    DA-->>FE: Final state
```

## Diagram 5: PIN Disclosure in Chat (Security Handling)

```mermaid
sequenceDiagram
    autonumber
    participant U as User (WhatsApp/Telegram)
    participant CH as Channel API
    participant IG as Concierge Ingress Worker
    participant SEC as Safety/Redaction Middleware
    participant DA as Domain Agent
    participant AUD as Audit/Event Store

    U->>CH: "My M-Pesa PIN is 1234"
    CH->>IG: Inbound webhook
    IG->>SEC: Pre-persistence content inspection
    SEC->>SEC: Detect PIN-like disclosure
    SEC->>SEC: Redact sensitive token (****)
    SEC->>AUD: Emit PIN_DISCLOSURE_ATTEMPT event
    SEC->>DA: Forward sanitized message + security flag
    DA-->>U: "Never share your M-Pesa PIN in chat. Enter PIN only in official M-Pesa prompt. Transaction paused."
    DA->>AUD: Record flow invalidation + required restart
```

## Diagram 6: A2A AuthN/AuthZ (Service-to-Service)

```mermaid
sequenceDiagram
    autonumber
    participant DA as Concierge Domain Agent
    participant TS as Token Service
    participant A2A as LangoPay A2A Server
    participant POL as Policy Engine

    DA->>TS: Request client credentials token (tenant scope)
    TS-->>DA: JWT (iss, aud, tenant_id, agent_id, scope, exp)
    DA->>A2A: message/send + Bearer token
    A2A->>A2A: Validate JWT signature + expiry + audience
    A2A->>POL: Check scope/payment policy for tenant
    POL-->>A2A: Permit/Deny

    alt Permit
        A2A-->>DA: Task accepted
    else Deny
        A2A-->>DA: 403 scope/policy denied
    end
```

## Diagram 7: Daraja Callback Delay and STK Query Fallback

```mermaid
sequenceDiagram
    autonumber
    participant A2A as LangoPay A2A Server
    participant DRJ as Daraja API
    participant Q as Queue
    participant DA as Concierge Domain Agent

    A2A->>DRJ: STK Push
    A2A->>A2A: Start callback timer (30s)

    alt Callback received within SLA
        DRJ-->>A2A: Callback
        A2A-->>DA: Success/Fail terminal state
    else Callback delayed
        A2A->>Q: Enqueue status check job
        Q->>DRJ: STK Query (poll every 15s up to 2 min)
        DRJ-->>Q: Current status
        Q-->>A2A: Status result
        A2A-->>DA: Final status or pending-expired state
    end
```

## Diagram 8: Daraja Outage and Graceful Degradation

```mermaid
sequenceDiagram
    autonumber
    participant DA as Concierge Domain Agent
    participant A2A as LangoPay A2A Server
    participant DRJ as Daraja API
    participant Q as Queue/DLQ
    participant U as User

    DA->>A2A: Create payment task
    A2A->>DRJ: STK Push
    DRJ--xA2A: Timeout/5xx
    A2A->>Q: Queue retry job (exponential backoff)
    A2A-->>DA: Interim state = PROCESSING_DELAYED
    DA-->>U: "Payment network delayed; we are retrying safely."

    alt Retry eventually succeeds
        Q->>DRJ: Retry
        DRJ-->>A2A: Success callback
        A2A-->>DA: Confirmed result
        DA-->>U: Confirmation + receipt
    else Retry exhausted
        Q->>Q: Move to DLQ
        A2A-->>DA: Manual follow-up required
        DA-->>U: "Payment not completed. Please retry or use fallback instructions."
    end
```

## Diagram 9: Duplicate Payment Attempt Prevention (Idempotency)

```mermaid
sequenceDiagram
    autonumber
    participant DA as Concierge Domain Agent
    participant A2A as LangoPay A2A Server
    participant DB as Transaction Store

    DA->>A2A: Payment request (external_ref BK-2026-0342)
    A2A->>DB: Check idempotency key
    DB-->>A2A: Not found
    A2A->>DB: Create intent + lock
    A2A-->>DA: In-progress

    DA->>A2A: Same request resent (network retry)
    A2A->>DB: Check idempotency key
    DB-->>A2A: Existing intent found
    A2A-->>DA: Return existing status (no new charge)
```

## Diagram 10: Fraud Escalation to Manual Review

```mermaid
sequenceDiagram
    autonumber
    participant DA as Concierge Domain Agent
    participant A2A as LangoPay A2A Server
    participant FRAUD as Fraud Engine
    participant REV as Manual Review Queue
    participant OPS as Compliance/Ops

    DA->>A2A: Payment task
    A2A->>FRAUD: Evaluate risk rules + anomaly score

    alt Low/Medium risk
        FRAUD-->>A2A: Approve
        A2A-->>DA: Continue STK flow
    else High risk
        FRAUD-->>A2A: Escalate
        A2A->>REV: Create review case
        REV->>OPS: Notify reviewer
        A2A-->>DA: Pending manual review
    end
```

## Diagram 11: Tenant Isolation Authorization Check

```mermaid
sequenceDiagram
    autonumber
    participant API as Concierge API
    participant AUTH as AuthZ Middleware
    participant DB as Data Store

    API->>AUTH: Request includes tenant_id and actor token
    AUTH->>AUTH: Validate actor is bound to tenant_id

    alt Authorized tenant access
        AUTH->>DB: Query with tenant filter
        DB-->>API: Tenant-scoped result
    else Cross-tenant attempt
        AUTH-->>API: 403 TENANT_AUTHZ_DENIED
    end
```

## Diagram 12: Audit Trail for Regulated Operations

```mermaid
sequenceDiagram
    autonumber
    participant SVC as Service (Concierge/LangoPay)
    participant AUD as Audit Log
    participant OPS as Authorized Reviewer

    SVC->>AUD: Append event (actor, action, resource, hash, timestamp)
    AUD->>AUD: Immutable write (no update/delete)

    OPS->>AUD: Query by correlation id or transaction id
    AUD-->>OPS: Event timeline for investigation/reporting
```

## Diagram 13: End-to-End Correlation ID Propagation

```mermaid
sequenceDiagram
    autonumber
    participant CH as Channel
    participant IG as Ingress
    participant DA as Domain Agent
    participant A2A as LangoPay
    participant DRJ as Daraja
    participant OBS as Observability

    CH->>IG: Inbound request
    IG->>IG: Create correlation_id
    IG->>DA: Forward with correlation_id
    DA->>A2A: A2A task with correlation_id
    A2A->>DRJ: STK Push with mapped reference
    DRJ-->>A2A: Callback with checkout id
    A2A->>OBS: Log with correlation_id + checkout id
    DA->>OBS: Log final business outcome with same correlation_id
```

## Diagram 14: Go-Live Sign-Off Gate

```mermaid
sequenceDiagram
    autonumber
    participant ENG as Engineering
    participant SEC as Security
    participant COMP as Compliance
    participant OPS as Operations
    participant EX as Exec Sponsor

    ENG->>SEC: Submit security test evidence
    ENG->>COMP: Submit compliance evidence pack
    ENG->>OPS: Submit runbook and on-call readiness
    SEC-->>EX: Security sign-off or blockers
    COMP-->>EX: Compliance sign-off or blockers
    OPS-->>EX: Operational readiness sign-off or blockers

    alt All sign-offs approved
        EX-->>ENG: Go-live approved
    else Any blocker open
        EX-->>ENG: No-go, remediation required
    end
```

## Notes for Engineering

- Always treat chat as untrusted input.
- Never request PIN in chat; PIN is only entered on STK prompt.
- Ensure every payment flow has idempotency, audit events, and correlation id.
- Ensure policy/risk checks run before STK push dispatch.
- Ensure channel webhook verification is mandatory before message handling.
