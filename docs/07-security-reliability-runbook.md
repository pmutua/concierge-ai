# Security and Reliability Runbook



Updated: April 2026

Project: Concierge AI



> **Who reads this:** Platform engineers, on-call engineers, the Concierge Ops Agent, and the Engineering Agent. In a P1 incident, the CEO Agent receives an automatic alert and escalates to the founder if an action exceeds its authority threshold (see §9).

>

> **Related documents:**

> - PIN detection patterns → `05-technical-design.md §6`

> - Auth trust chain → `02-system-architecture.md §8–§10`

> - Concierge AI company agent authority thresholds → `03-worker-runtime-design.md §11`



---



## 1. Reliability Objectives



| Objective | Target |

|---|---|

| Platform uptime | >=99.9% |

| Payment success rate | >=95% (target), >=92% minimum guardrail |

| A2A p99 latency | <500ms short-term, <300ms medium-term |

| Incident acknowledgment | <=15 minutes for P1 |

| Daraja STK callback receipt | <=30s p95 |

| DO cold-start p99 | <200ms |



---



## 2. Incident Severity



| Severity | Definition | Acknowledgment | Responder |

|---|---|---|---|

| P0 | Security breach: data exfiltration, PIN exposure, unauthorized payment execution | Immediately | Ops Agent → Engineering Agent → Founder (human-in-loop) |

| P1 | Payment execution degraded or unavailable; auth system unavailable | <=15 minutes | Ops Agent → Engineering Agent; CEO Agent alerted |

| P2 | Partial service degradation affecting a subset of tenants; workaround exists | <=1 hour | Ops Agent, Customer Success Agent notified |

| P3 | Minor issue with limited user impact; non-payment features degraded | Same business day | Engineering team |



> **P0 note:** The CEO Agent CANNOT autonomously authorize remediation that involves revoking a tenant's access, resetting payment credentials, or touching Daraja configuration. These require founder approval. The CEO Agent's role is to gather context, alert the founder, and hold state while awaiting authorization.



---



## 3. Standard Incident Workflow



1. **Detect** — Automated alert fires (see §6 thresholds). Ops Agent logs alert with `correlationId`.

2. **Classify** — Ops Agent or on-call engineer assigns severity (P0–P3) and incident ID.

3. **Assign Commander** — P0/P1: human engineer as incident commander. P2/P3: Ops Agent coordinates.

4. **Stabilize** — Execute the relevant runbook (§4). Document every action with timestamp.

5. **Communicate** — Internal: status to Engineering Agent + CEO Agent. External: status page update for P1+.

6. **Recover** — Validate health metrics match targets in §1.

7. **Post-Incident Analysis** — Published within 48h for P0/P1; within 5 days for P2; optional for P3.



---



## 4. Incident Runbooks



### 4.1 Daraja API Degradation (P1)



**Trigger:** Payment success rate drops below 92% OR Daraja callback p95 exceeds 45s for >2 consecutive checks.



**Immediate actions:**

1. Confirm degradation is Daraja-side (check `api.safaricom.co.ke` status page).

2. Enable queue/retry mode: set `DARAJA_RETRY_MODE=queue` via Wrangler secret (avoids double-charging).

3. Enable STK Query fallback: LangoPay's `querySTKStatus()` polls for callbacks that did not arrive.

4. Notify tenant-facing Customer Success Agent — auto-generates status message to affected tenants.

5. Set all pending transactions to `status='pending_callback_recovery'` in LangoPay's `payment_transactions` table.



**Exit criteria:** Error rate returns below 5% AND callback latency p95 back below 30s for 10 minutes.



**Post-incident:** Replay all `pending_callback_recovery` transactions. Audit final states before marking resolved.



---



### 4.2 A2A Communication Failure (P1)



**Trigger:** Domain Orchestrator receives >=3 consecutive 5xx or connection timeout responses from LangoPay A2A server.



**Immediate actions:**

1. Check `api.langopay.co/health` — distinguish worker failure from DO failure from Daraja upstream.

2. Check `LANGOPAY_A2A_CLIENT_SECRET` expiry — KV secrets should not expire but verify TTL.

3. If Worker-level failure: trigger Deploy Manager (Platform Engineering Agent pushes last known good deploy with human approval).

4. If only Daraja upstream (A2A server healthy): follow §4.1 above.

5. Route affected payment flows to manual fallback queue (tracked in `payment_transactions.status='manual_review'`).



**DO NOT** attempt to re-route MAP domain agents to call Daraja directly. This is a permanent architectural boundary.



**Exit criteria:** `api.langopay.co/health` returns 200; A2A p99 below 500ms for 5 minutes.



---



### 4.3 PIN Disclosure Attempt (P0)



This runbook covers detection of a user attempting to share their M-Pesa PIN in a channel message.



**Detection patterns (from `05-technical-design.md §6.3`):**

```

Pattern A (explicit): /\b(pin|mpesa pin|m-pesa pin)\b.*\b\d{4,6}\b/i

Pattern B (contextual): /\b\d{4}\b/ — only when in payment challenge state

```



**Automated response (fires BEFORE any persistence):**

1. Redact body — replace matched value with `"****"`.

2. Emit `PIN_DISCLOSURE_ATTEMPT` audit event with: `tenantId`, `userId`, `channelType`, `correlationId`, timestamp.

3. Invalidate current payment flow — set `payment_transactions.status = 'cancelled_pin_disclosure'`.

4. Respond to user: *"Never share your M-Pesa PIN in this chat. Your PIN is only entered on the secure M-Pesa prompt that appears on your phone. We've cancelled this transaction for your safety. Please try again."*

5. Do NOT persist the original message body anywhere.



**If pattern fires repeatedly for same user (>=3 times within 24h):**

- Compliance Agent is automatically alerted.

- Compliance Agent logs a `HIGH_FREQUENCY_PIN_ATTEMPT` event.

- Customer Success Agent initiates an outbound education message to the subscriber.

- No human action required unless Compliance Agent escalates.



**If the redaction middleware ITSELF fails (critical):**

- This is a P0 security incident.

- Immediately suspend message persistence for the affected channel.

- Notify Engineering Agent to inspect the middleware and patch.

- Do NOT resume persistence until middleware is verified.



---



### 4.4 Fraud Spike (P1)



**Trigger:** Fraud Engine anomaly score average exceeds 0.7 for >=10 transactions within any 30-minute window, OR a single transaction receives anomaly score >=0.9.



**Immediate actions:**

1. Fraud Engine auto-holds transactions with score >=0.8 (already in baseline behavior).

2. Lower auto-hold threshold to 0.6 via `FRAUD_HOLD_THRESHOLD` KV key (no deploy needed).

3. Add extra confirmation step for all transactions >KES 5,000 regardless of score.

4. Audit recent rule performance: check false-positive rate against `fraud_events.feedback` in the past 7 days.

5. Route high-risk transactions to `payment_transactions.status='manual_fraud_review'` queue.



**Compliance Agent** will automatically generate a report for CBK if the fraud spike involves >=5 distinct users.



**Exit criteria:** Anomaly score average drops below 0.5; no new transactions with score >=0.8 for 30 minutes.



---



### 4.5 Tenant Secret Suspected Compromised (P0)



**Trigger:** Unusual API usage pattern on a tenant's channel surface, or direct report from tenant.



**Immediate actions:**

1. Suspend the affected tenant's channel surface immediately: set `channel_surfaces.active = false` in D1.

2. Rotate the compromised secret: generate new token, write to KV at `tenant_secrets:{tenantId}:{name}`.

3. Invalidate all active subscriber sessions for the tenant: purge `session:{tenantId}:*` from KV.

4. Emit `TENANT_SECRET_ROTATION` audit event.

5. Notify the tenant (Customer Success Agent sends WhatsApp/email notification).

6. Re-activate channel surface only after tenant confirms new secret is in place.



> **Authority boundary:** Suspending a tenant requires founder approval (via CEO Agent escalation). Rotating a secret does NOT require approval — this is a security response. The Ops Agent can execute steps 2–4 autonomously.



---



### 4.6 Unauthorized Admin Route Access Attempt (P0)



**Trigger:** CF Access JWT validation failure on `/admin/*` route, OR `CONCIERGE_INTERNAL_SECRET` mismatch on `/internal/*` route.



**Immediate actions:**

1. The Ingress Worker already returns 403 and emits `UNAUTHORIZED_ADMIN_ATTEMPT` audit event automatically.

2. If >=3 attempts from same CF Ray IP within 10 minutes: Compliance Agent reviews source.

3. If the attempt bypassed CF Access (impossible under normal operation but worth checking): treat as a P0 platform breach and escalate to Engineering Agent + founder immediately.

4. Check whether `DEV_MODE=true` is accidentally set in production — this would disable CF Access bypass. If found, redeploy immediately with correct config.



---



### 4.7 DO Key Namespace Violation (P0)



**Trigger:** Any code path attempts to construct a Durable Object key using `tenantId` derived from user-supplied input (rather than the verified `channel_surfaces` lookup).



**This should never occur in production if code review gates are working.** If detected:

1. Immediately roll back the deploy that introduced the change.

2. Audit all DO access logs for the period the vulnerable code was live.

3. Identify any tenant data that may have been accessed cross-tenant.

4. Notify affected tenants.

5. Engineering Agent generates a full cross-tenant access report for Compliance Agent.

---

## Section 5 — Compliance and Regulatory Dossier

*Consolidated from former standalone document (14-compliance-regulatory.md).*

### 5.1 Compliance Position

Concierge AI treats payment compliance as a core operating function. LangoPay is the payment execution surface and is designed to keep auditability, access control, and incident response explicit.

### 5.2 Regulatory Roadmap Status

| Requirement | Authority | Timeline | Status | Owner |
|---|---|---|---|---|
| Daraja ISV Certification | Safaricom | Month 1-3 | In progress | Payments Lead |
| AML/KYC Program | CBK-aligned | Month 1-2 | In progress | Compliance Lead |
| Data Protection Registration | ODPC | Month 1 | Filed | Compliance Lead |
| Business Registration | Registrar of Companies | Complete | Active | Legal |
| Tax Compliance | KRA | Complete | Active | Finance |
| WhatsApp Business API | Meta | Month 1 | Submitted | Product Ops |

### 5.3 Control Framework

| Control Area | Implementation |
|---|---|
| Identity and access | Role-based access with least privilege |
| Payment confirmation | Human-in-the-loop confirmation before execution |
| Auditability | Immutable audit trail for admin/payment operations |
| KYC/AML screening | Third-party KYC provider + sanctions checks |
| Data protection | Encryption in transit and at rest; residency controls |
| Incident management | Defined incident severity and response protocol |

### 5.4 KYC/AML Operating SLAs

| Process | SLA | Escalation |
|---|---|---|
| Standard KYC review | <=24 hours | Escalate to Compliance Lead at 24h |
| Enhanced due diligence | <=48 hours | Escalate to Legal + Compliance at 48h |
| Sanctions alert triage | <=4 hours | Immediate hold and manual review |
| Suspicious activity review | <=24 hours | Compliance committee review |

### 5.5 Incident and Reporting Protocol

- P1 incidents: immediate incident bridge, executive notification, customer status update cadence
- P2 incidents: engineering and compliance response within same business day
- Post-incident: root cause report, preventive action, and control update

### 5.6 Evidence Checklist for Diligence

| Evidence | Status | Notes |
|---|---|---|
| Daraja application receipts and correspondence | Pending upload | Add as annex |
| KYC provider agreement and process docs | Pending upload | Add signed agreement |
| AML policy and sanctions workflow | Drafting | Finalize for board approval |
| Access control and role matrix | In progress | Export current permission model |
| Incident response playbook | In progress | Link to runbook |
| Data protection registration proof | Pending upload | ODPC filing receipt |

### 5.7 Open Items Before Next Fundraise

- Finalize production go-live evidence for Daraja
- Complete compliance KPI dashboard in monthly board pack
- Run at least one compliance tabletop exercise and record outcomes

### 5.8 KDPA (Kenya Data Protection Act 2019) Implementation

**Status:** Implemented in migration 0012 and worker code (April 2026).

**Database tables:**
- `consent_records` — Tracks all consent decisions per subscriber (scope, given/withdrawn, policy version, collection method)
- `data_subject_requests` — Full DSAR lifecycle (access, export, erasure, rectification, objection)
- `data_breaches` — Breach registry with ODPC notification tracking and 72-hour timer
- `automated_decisions` — AI/automated decision log per §35 (lead scoring, fraud detection, churn analysis)
- `retention_schedule` — Data retention policy by data type (seeded with BRD-specified values)

**Worker enforcement:**
- Subscriber onboarding includes privacy notice and records implicit consent via chat
- Lead scoring (`lead-qualifier.ts`) respects `profiling_opt_out` flag — skipped when subscriber opts out
- Automated decisions logged for: lead scoring, fraud detection (non-allow), churn detection (medium/high risk)
- DSAR processing: `export` gathers all subscriber data to R2 JSON; `erasure` anonymizes PII across tables
- Public privacy info endpoint: `GET /api/chat/privacy` (no auth required)

**Admin console (`@concierge/admin`):**
- KDPA Compliance page with 3 tabs: DSAR management, Breach registry, Data retention schedule
- Platform-wide DSAR overview with pending count
- Process DSARs (export/erasure) directly from admin UI

**ODPC 72-hour breach notification:**
- Breach registry tracks `odpc_notified` flag and `odpc_notified_at` timestamp
- Admin UI displays "No — 72h required" badge for unreported breaches

**Data retention schedule (seeded):**
- Conversations/messages: 30 days active, archived to R2
- Redacted PIN segments: 30 days
- AI model calls / error events: 90 days
- Audit logs: 90 days D1, archived to R2 for 2 years
- Transactions / KYC documents / compliance logs: 7 years



---



### 4.8 Platform Deployment Failure (P2)



**Trigger:** Deploy Monitor detects that a production deployment did not reach healthy state within 5 minutes.



**Immediate actions:**

1. Platform Engineering Agent's Deploy Manager immediately initiates a rollback to the previous pinned deployment.

2. Human approval IS required for the rollback deploy (same gate as forward deployment).

3. Run smoke tests against the rolled-back version.

4. Root-cause the failure before re-attempting the original deploy.



---



## 5. Security Controls Summary



| Control | Implementation | Where Defined |

|---|---|---|

| Encryption in transit | TLS 1.2+ enforced by Cloudflare on all edges | Cloudflare WAF config |

| Encryption at rest | Cloudflare D1, KV, R2 encrypted at rest by default | Cloudflare platform |

| Webhook signature verification | HMAC-SHA256 (Meta), token hash (Telegram), AT signature — verified in Ingress Worker middleware | `src/ingress/middleware/` |

| Secrets management | Wrangler secrets (platform) + KV (per-tenant) — never in source or D1 | `buildTenantEnvVars()` |

| Access model | Least privilege: sub-agents only receive secrets needed for their current step | `03-worker-runtime-design.md §15` |

| Audit logs | Append-only event log for all trust boundary crossings, payment state transitions, admin actions | Platform D1: `audit_log` |

| Payment human-in-the-loop | STK PIN entered on Safaricom SIM toolkit — outside system boundary | `05-technical-design.md §6` |

| PIN redaction | Runs BEFORE any persistence; redacts + emits `PIN_DISCLOSURE_ATTEMPT` event | `src/ingress/middleware/pin-redact.ts` |

| Multi-tenant isolation | DO key namespacing, `WHERE tenant_id = ?` in all queries, R2 prefix, KV scoping | `03-worker-runtime-design.md §9` |

| Cross-tenant access prevention | `tenantId` ALWAYS from `channel_surfaces` lookup, NEVER from user input | Ingress Worker routing logic |

| Idempotency | `{tenant_id}:{user_id}:{external_ref}:{amount}:{5min_window}` keys on all payment operations | LangoPay Payment Orchestrator |

| Admin route gating | CF Access JWT (hardware key sources) on `/admin/*`; `CONCIERGE_INTERNAL_SECRET` on `/internal/*` | Ingress Worker auth middleware |

| RBAC enforcement | `resolveRole` + `requirePermission()` middleware on all 89 admin routes; 9 roles, 40 permissions | `src/ingress/middleware/permissions.ts` |



### 5.1 Security Event Taxonomy (Implemented)



All security events are emitted via `emitSecurityEvent()` → D1 `audit_log` + `WEBHOOK_QUEUE`.



| Event Type | When Emitted | Severity |

|---|---|---|

| `PIN_DISCLOSURE_ATTEMPT` | User sends M-Pesa PIN in chat | Critical |

| `PAYMENT_POLICY_DENIED` | Payment blocked by tenant policy | High |

| `PAYMENT_RISK_ESCALATED` | Fraud score triggers human review | High |

| `PAYMENT_CALLBACK_DELAY` | Daraja callback exceeds SLO | Medium |

| `A2A_AUTH_FAILURE` | Invalid A2A JWT (wrong issuer/aud/scope) | High |

| `MCP_SCOPE_DENIED` | MCP tool call with insufficient scope | High |

| `TENANT_AUTHZ_DENIED` | Non-member accesses tenant resource | High |

| `ADMIN_PERMISSION_DENIED` | User lacks permission for admin action | Medium |

| `TEAM_MEMBER_INVITED` | New team member added to tenant | Low |

| `TEAM_MEMBER_SUSPENDED` | Team member removed/disabled | Medium |

| `TEAM_ROLE_CHANGED` | User's role changed within tenant | Medium |

| `BILLING_PLAN_CHANGED` | Tenant billing plan upgraded/downgraded | Medium |

| `CHANNEL_CONFIGURED` | Channel (WhatsApp/Telegram) created/updated | Low |

| `PAYMENT_RETRIED` | Failed payment manually retried | Medium |

| `TENANT_SETTINGS_CHANGED` | Tenant configuration modified | Low |



---



## 6. Monitoring and Alerting



| Signal | Metric Name | Alert Threshold | Owner | Agent Responder |

|---|---|---|---|---|

| Payment success rate | `payment.success_rate` | <92% for 24h | CTO | Ops Agent → CEO Agent alert |

| Daraja callback latency | `daraja.callback_p95_ms` | >45s for 2h | Payments Lead | Ops Agent |

| A2A p99 latency | `a2a.p99_ms` | >500ms sustained 1h | Platform Lead | Ops Agent |

| LLM cost spike | `llm.cost_monthly_delta_pct` | >25% month-over-month | CTO + Finance | Finance Agent |

| PIN disclosure attempts | `security.pin_disclosure_count` | Any event | Compliance Lead | Compliance Agent |

| Fraud Engine spike | `fraud.anomaly_score_avg_30m` | >0.7 for 10+ txns | Payments Lead | Ops Agent |

| DO cold-start p99 | `do.cold_start_p99_ms` | >200ms | Platform Lead | Ops Agent |

| Unauthorized admin attempts | `security.admin_auth_failure_count` | >=3 within 10 min | Security Lead | Compliance Agent |

| Tenant secret rotation events | `security.secret_rotation_count` | Any event | Security Lead | Compliance Agent |

| Error rate | `worker.error_rate_5m` | >5% for 5 min | Platform Lead | Ops Agent |

| Queue depth | `queue.dlq_depth` | >100 | Platform Lead | Ops Agent |



---



## 7. Recovery Targets



| Metric | Target |

|---|---|

| RTO for core payment flow | <=2 hours |

| RTO for channel ingress | <=30 minutes (Cloudflare global routing provides automatic failover) |

| RTO for admin/ops functions | <=4 hours |

| RPO for payment records | Near-zero (D1 replicated; R2 versioned) |

| RPO for audit logs | Zero (append-only; any loss is a P0) |



**Geographic failover:** NBO (Nairobi) is primary; JNB (Johannesburg) is fallback. Cloudflare Durable Object location hints default to Africa South region. In a regional NBO failure, DOs migrate automatically — no manual action required.



---



## 8. Operational Cadence



- **Continuous:** Automated alerts (§6) monitored by Ops Agent

- **Daily:** Service health check by Ops Agent; alert review sent to Engineering Agent

- **Weekly:** Incident trend review (Engineering Agent generates report); fraud rule tuning (Payments Lead + Compliance Agent)

- **Monthly:** Reliability KPI review with leadership; CEO Agent presents uptime and payment success metrics to founders

- **Quarterly:** Failover drill (Engineering Agent coordinates, human engineer executes); tabletop security exercise; CBK compliance review (Compliance Agent drafts)



---



## 9. Company Agent Incident Response Roles



| Agent | P0 Role | P1 Role | P2 Role |

|---|---|---|---|

| **CEO Agent** | Receives alert immediately; escalates to founder for any action requiring approval; holds incident state | Receives alert; tracks incident duration | Notified on resolution |

| **Engineering Agent** | Owns technical investigation; coordinates Platform Engineering Agents for deploy rollback | Primary technical responder | Reviews and assigns fix |

| **Ops Agent** | Executes runbook steps autonomously (where within authority); documents every action | Incident coordinator for P1 | First responder |

| **Compliance Agent** | Generates CBK/CA notification if required; logs all security events | Monitors for compliance triggers | No role |

| **Customer Success Agent** | Notifies affected tenants with status updates | Notifies affected tenants | Monitors tenant impact |

| **Finance Agent** | Tracks financial impact of incident (refunds, SLA credits) | No active role | No active role |



**Authority boundaries for agents:**

- Agents can act autonomously within their authority (e.g., secret rotation, queue pause, threshold changes).

- Tenant suspension, production deployments, financial commitments >KES 50,000 → CEO Agent escalates to **human founder for approval**.

- Regulatory filings to CBK/CA → Compliance Agent drafts; human founder reviews and authorizes.



---



## 10. Post-Incident Analysis Template



```

## Incident ID: KY-INC-{YYYY}-{NNN}

**Severity:** P0 / P1 / P2 / P3

**Date:** {date}

**Duration:** {start_time} → {resolution_time}

**Commander:** {name or agent}



### Timeline

{timestamp} — {event}



### Root Cause

{technical root cause}



### Impact

- Tenants affected: {count}

- Transactions affected: {count}

- User-facing duration: {minutes}



### What Went Well

{items}



### What Went Wrong

{items}



### Action Items

| Action | Owner | Due Date |

|---|---|---|

| {action} | {owner} | {date} |

```



