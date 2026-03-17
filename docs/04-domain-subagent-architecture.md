# Kynes MAP — Domain Agent Sub-Agent Architecture

## Full Analysis, Design Recommendation & Implementation Guide



| Field | Value |

|---|---|

| Document | Domain Sub-Agent Architecture |

| Version | 1.0 |

| Date | March 2026 |

| Status | Design Recommendation — Awaiting Engineering Sign-Off |

| Authors | Platform Architecture, Product |

| Classification | CONFIDENTIAL — Internal Engineering & Leadership |



---



## Table of Contents



1. [Executive Summary — The Architecture Gap](#1-executive-summary--the-architecture-gap)

2. [Current Architecture Analysis](#2-current-architecture-analysis)

3. [The Sub-Agent Design Pattern](#3-the-sub-agent-design-pattern)

4. [The B2B2C Subscription Model](#4-the-b2b2c-subscription-model)

5. [Domain Orchestrator + Sub-Agent Breakdown (All 10 Domains)](#5-domain-orchestrator--sub-agent-breakdown-all-10-domains)

6. [A2A Topology with Sub-Agents](#6-a2a-topology-with-sub-agents)

7. [Identity and Access Model (3-Tier)](#7-identity-and-access-model-3-tier)

8. [Data Model Extensions](#8-data-model-extensions)

9. [Workflow Engine Design](#9-workflow-engine-design)

10. [Subscription Service Architecture](#10-subscription-service-architecture)

11. [LangoPay Integration Points Per Sub-Agent](#11-langopay-integration-points-per-sub-agent)

12. [Revenue Impact and Monetization](#12-revenue-impact-and-monetization)

13. [Infrastructure Implications](#13-infrastructure-implications)

14. [Implementation Roadmap](#14-implementation-roadmap)

15. [Architecture Decision Records (ADRs)](#15-architecture-decision-records-adrs)

16. [Open Questions](#16-open-questions)



---



## 1. Executive Summary — The Architecture Gap



### 1.1 What Was Identified



The current Kynes MAP architecture defines **10 domain agents** (Hospitality, Real Estate, Healthcare, Finance/SACCO, Retail, Agriculture, Education, HR & Staffing, Logistics, Legal) as flat, single-agent entities. Each domain agent:



- Maintains per-user conversational state in a Durable Object

- Handles NLP routing in one direction: understand intent → delegate payment to LangoPay

- Has no internal decomposition into sub-workflows

- Has no concept of **end-user subscribers** (paying tenants, patients, students) as distinct from the SME operator/admin



This creates a critical product and architecture gap. When Kynes approaches a real estate firm, the firm's operational need is not just "send an M-Pesa request." They need:



1. **Tenant onboarding** — digital contract signing, deposit collection, unit assignment

2. **Recurring rent collection** — monthly reminders, payment, auto-reconciliation

3. **Maintenance management** — issue logging, technician dispatch, resolution tracking

4. **Lease management** — renewals, terminations, legal notices

5. **Financial reporting** — statements, receipts, analytics

6. **End-tenant self-service** — tenants need to pay, report, and query 24/7 via WhatsApp



The same depth applies to **every domain**: hospitality has check-in, housekeeping, booking management; healthcare has appointment booking, prescription management, patient history; finance/SACCO has loan applications, member management, disbursement.



### 1.2 What This Document Does



This document defines:



- **The architectural pattern** for decomposing each domain agent into an Orchestrator + specialized Sub-Agents

- **The B2B2C subscription model** — how end users (tenants, patients, customers) subscribe to and interact with the agent suite

- **A complete sub-agent breakdown** for all 10 domains, detailing every workflow sub-agent, its triggers, steps, and LangoPay integration points

- **Data model, identity, workflow engine, and infrastructure changes** required to implement this at scale



### 1.3 Key Design Principle



> **One domain agent = one product suite.** When a business deploys the Real Estate Domain Agent, they are deploying a full property management platform that happens to be conversational and multi-channel. Not a chatbot.



---



## 2. Current Architecture Analysis



### 2.1 What Exists Today



```

User

  → Channel (WhatsApp/Telegram/USSD/Web)

    → Cloudflare Worker Ingress

      → [Domain Agent Durable Object] — single, undifferentiated

        → NLP: parse intent

        → If payment intent → A2A call to LangoPay

        → Return response to user

```



Each domain agent today is effectively:

- A conversational state machine with domain-specific prompts

- A thin wrapper over LangoPay for payment tasks

- A single Durable Object holding one user's conversation context



### 2.2 Gaps Identified



| Gap | Description | Business Impact |

|---|---|---|

| **No sub-workflows** | Domain agent handles everything in one undifferentiated loop | Cannot handle multi-step business workflows (onboarding takes days) |

| **No end-user subscriber model** | Only `tenants` (SMEs) are modeled as customers — no concept of SME's own customers | Cannot serve tenants, patients, customers as independent users |

| **No B2B2C identity layer** | Every user is either "SME operator" or "payer" — no middle-identity for subscribers | Cannot enforce access policies per subscriber type |

| **No durable workflow state** | Durable Objects hold only conversational context — no persistent multi-step process state | Tenant onboarding started on Day 1, lease signed on Day 3, deposit on Day 5 — cannot survive channel breaks |

| **No subscription model** | No mechanism for an end-user to "sign up" with a domain agent and get personalized access | Cannot offer tenants their own dashboard/history/preferences |

| **No inter-sub-agent routing** | No way to route "pay rent" to RentAgent and "report leak" to MaintenanceAgent in the same domain | As complexity grows, the monolithic domain agent becomes unmaintainable |

| **No domain-specific merchant/entity DB** | No per-tenant property DB, patient DB, product catalogue, etc. | Agents cannot maintain context about the business's own data |



---



## 3. The Sub-Agent Design Pattern



### 3.1 Architecture Model — Orchestrator + Sub-Agents



Each Domain converts from a single agent to a **Domain Suite** with three layers:



```

┌─────────────────────────────────────────────────────────────────────┐

│              DOMAIN SUITE — e.g., Real Estate                       │

│                                                                     │

│  ┌─────────────────────────────────────────────────────────────┐   │

│  │           DOMAIN ORCHESTRATOR AGENT                        │   │

│  │                                                             │   │

│  │  - Intent parsing and routing                              │   │

│  │  - User/subscriber identity resolution                     │   │

│  │  - Sub-agent discovery and delegation                      │   │

│  │  - Access policy enforcement (subscriber vs admin)         │   │

│  │  - Conversation context management                         │   │

│  └────────────────────────┬────────────────────────────────────┘   │

│                           │  (Internal A2A delegation)             │

│          ┌────────────────┼───────────────────────┐               │

│          ▼                ▼                       ▼               │

│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐    │

│  │ Sub-Agent A  │  │ Sub-Agent B  │  │  Sub-Agent C         │    │

│  │ Onboarding   │  │ Rent/Payment │  │  Maintenance         │    │

│  └──────────────┘  └──────────────┘  └──────────────────────┘    │

│                           │                                        │

│          ┌────────────────┴──────────────────────┐               │

│          ▼                                        ▼               │

│  ┌──────────────┐                      ┌───────────────────────┐  │

│  │ Sub-Agent D  │                      │  Sub-Agent E          │  │

│  │ Lease Mgmt   │                      │  Reports/Statements   │  │

│  └──────────────┘                      └───────────────────────┘  │

└─────────────────────────────────────────────────────────────────────┘

            │

            │  (External A2A — payment execution only)

            ▼

    ┌─────────────────┐

    │  LangoPay Agent │

    │  (STK Push, B2C,│

    │   Paybill, etc.) │

    └─────────────────┘

```



### 3.2 Sub-Agent Taxonomy



Each sub-agent has:



| Property | Description |

|---|---|

| **Agent ID** | Unique identifier, e.g., `re.rent-collection` (abbreviated domain prefix + sub-agent name) |

| **Domain** | Parent domain, e.g., `real-estate` |

| **Workflow Class** | `ADMIN_ONLY`, `SUBSCRIBER_FACING`, or `BOTH` |

| **Trigger Intents** | NLP intents that route to this sub-agent |

| **Workflow Type** | `SINGLE_TURN` (completes in one conversation), `MULTI_TURN` (spans multiple messages), or `LONG_RUNNING` (spans hours or days) |

| **LangoPay Calls** | Payment operations this sub-agent initiates |

| **State Store** | Where workflow state is persisted (Durable Object for active, D1 for durable) |

| **Access Control** | Which subscriber roles can trigger this sub-agent |



### 3.3 Internal vs External A2A



The platform uses two classes of A2A communication:



| Class | Scope | Auth Model | Latency | Use |

|---|---|---|---|---|

| **Internal A2A** | Within Kynes MAP — Orchestrator ↔ Sub-Agent | Short-lived internal JWT (no full OAuth flow) | <5ms same-edge | Domain Orchestrator delegating to Sub-Agents |

| **External A2A** | Kynes MAP → LangoPay, or External→LangoPay | Full OAuth2 client credentials with scoped tokens | <20ms same CF edge | Any agent initiating a payment or delegating to LangoPay |



This separation keeps the inter-sub-agent communication low-overhead while maintaining full security for payment operations.



### 3.4 Sub-Agent Durable Object Model



Each active workflow instance is a **dedicated Durable Object** with its own lifecycle:



```

WorkflowSubAgentDO (per active workflow instance)

  ├── workflowId: UUID

  ├── subAgentId: "re.tenant-onboarding"

  ├── subscriberId / userId

  ├── tenantId (SME/business)

  ├── currentStep: integer

  ├── stepResults: Map<stepId, result>

  ├── context: domain-specific payload

  ├── startedAt, lastActivityAt

  └── expiresAt (soft expiry, flows can be resumed)

```



Long-running workflows survive:

- Channel switches (started on WhatsApp, document signed via Web portal)

- User inactivity (timers trigger reminders)

- System restarts (Durable Object hibernation + D1 persistence)



---



## 4. The B2B2C Subscription Model



### 4.1 Three-Tier Identity Model



The current architecture has two identity tiers:

- **T1 (Platform):** Kynes.ai platform itself

- **T2 (SME/Business):** The business customer — the hotel, the landlord, the clinic



The missing tier is:

- **T3 (End-User Subscriber):** The hotel guest, the tenant, the patient — the SME's own customers



```

┌─────────────────────────────────────────────────────────────────────┐

│                    T1: KYNES.AI PLATFORM                            │

│    (Manages domain agents, billing for T2, global infrastructure)   │

└─────────────────────────┬───────────────────────────────────────────┘

                          │ deploys and configures

          ┌───────────────┼───────────────┐

          ▼               ▼               ▼

┌──────────────┐ ┌──────────────┐ ┌──────────────┐

│ T2: LANDLORD │ │ T2: CLINIC   │ │ T2: SACCO    │

│  (Tenant/SME)│ │  (Tenant/SME)│ │  (Tenant/SME)│

│  Pays Kynes  │ │  Pays Kynes  │ │  Pays Kynes  │

│  SaaS fee    │ │  SaaS fee    │ │  SaaS fee    │

└──────┬───────┘ └──────┬───────┘ └──────┬───────┘

       │ invites              │                │

       ▼                      ▼                ▼

┌──────────────┐ ┌──────────────┐ ┌──────────────┐

│ T3: TENANT   │ │ T3: PATIENT  │ │ T3: MEMBER   │

│  (Subscriber)│ │  (Subscriber)│ │  (Subscriber)│

│  Uses agent  │ │  Uses agent  │ │  Uses agent  │

│  for free or │ │  for free    │ │  for free or │

│  small fee   │ │              │ │  small fee   │

└──────────────┘ └──────────────┘ └──────────────┘

```



### 4.2 How End-User Subscription Works



**Step 1 — Business deploys agent.**

The landlord (T2) configures their Real Estate Domain Suite: enters their property addresses, paybill number, unit numbers, rent amounts. Kynes creates a unique WhatsApp/USSD access point for their agent.



**Step 2 — Business invites end users.**

The landlord shares a WhatsApp link, USSD code, or QR code with their tenants. Example: "Message +254700XXXXX to manage your tenancy with Greenpark Apartments."



**Step 3 — End user subscribes.**

The tenant messages the number. The Onboarding Sub-Agent:

1. Confirms they are a tenant of [Business Name]

2. Collects their name, national ID (or passport), and unit number

3. Runs lightweight KYC (for rent payments above CBK threshold)

4. Creates a `subscriber` record linked to the business (`tenant_id`) and their phone (`msisdn`)

5. Sends a welcome message and menu of available services



**Step 4 — End user gets personalized access.**

The subscriber is now identified. Every subsequent message to the agent:

- Is resolved to their subscriber profile automatically (by phone/MSISDN)

- Shows their personalized state: "Your rent is KES 25,000 due 1st April. You owe KES 2,000 from last month."

- Allows them to trigger subscriber-facing sub-agents (pay rent, report maintenance, get statement)

- Blocks admin-only sub-agents (no access to configure properties or see all units' data)



### 4.3 Subscription Tiers for End-User Subscribers



The SME (T2) can offer different tiers of service to their end users (T3):



| Tier | Who Pays | What the Subscriber Gets |

|---|---|---|

| **Basic (Free to subscriber)** | T2 absorbs cost | Rent payment, maintenance requests, balance check, receipts |

| **Premium (Small subscriber fee)** | T3 pays directly (e.g., KES 50/month) | All Basic + lease documents, smart reminders, payment scheduling, history export |

| **Enterprise bundle** | T2 pre-pays for all subscribers | Customized branding, dedicated support channel, advanced analytics |



**Revenue implication:** This opens a **T3 subscription revenue stream** that does not exist in the current model. Even at KES 50/month per active subscriber, 10,000 tenants across 100 landlord clients = KES 500K/month = ~$3,800/month in subscriber fees alone.



---



## 5. Domain Orchestrator + Sub-Agent Breakdown (All 10 Domains)



---



### 5.1 Real Estate Domain Suite



**Target Customer (T2):** Property management companies, individual landlords, real estate agencies, property developers



**Target Subscriber (T3):** Tenants (residential and commercial), prospective renters



---



#### Real Estate — Sub-Agents



| Sub-Agent ID | Name | Class | Workflow Type | Description |

|---|---|---|---|---|

| `re.onboarding` | Tenant Onboarding | ADMIN_ONLY | LONG_RUNNING | New tenant intake from lead to signed lease |

| `re.rent-collection` | Rent Collection | SUBSCRIBER + ADMIN | SINGLE_TURN | Monthly rent payment and reconciliation |

| `re.maintenance` | Maintenance Management | SUBSCRIBER + ADMIN | MULTI_TURN | Report, track, and resolve maintenance issues |

| `re.lease-management` | Lease Management | ADMIN_ONLY | LONG_RUNNING | Renewals, terminations, addenda, notices |

| `re.property-listing` | Property Listings | ADMIN_ONLY | MULTI_TURN | Advertise vacancies, qualify leads, schedule viewings |

| `re.statements` | Statements & Receipts | SUBSCRIBER + ADMIN | SINGLE_TURN | Generate rent statements, payment history, tax receipts |

| `re.inspection` | Inspection Scheduling | BOTH | MULTI_TURN | Book and track move-in/move-out inspections |

| `re.analytics` | Property Analytics | ADMIN_ONLY | SINGLE_TURN | Occupancy, revenue per unit, arrears aging, trend reports |



---



#### `re.onboarding` — Tenant Onboarding Workflow



**Trigger Intents:** "Add new tenant", "Tenant applied for unit 3B", "Onboard tenant"



**Actor:** Admin (property manager) initiates; tenant completes self-service steps



**Workflow Steps:**



```

Step 1 (Admin):    Select unit and set rent terms (amount, payment date, deposit)

Step 2 (System):   Generate unique invite link/code for prospective tenant

Step 3 (Admin):    Share invite with tenant via WhatsApp

Step 4 (Tenant):   Tenant activates invite — collects full name, national ID, phone

Step 5 (System):   Run KYC (Smile Identity) — identity validation + sanctions check

  → Pass: continue  

  → Fail: notify admin, pause workflow, await admin decision

Step 6 (System):   Generate digital lease agreement (PDF) with tenant details and terms

Step 7 (Tenant):   Send lease to tenant → "Reply ACCEPT to sign" (digital consent recorded)

Step 8 (Tenant):   Request deposit payment — A2A → LangoPay STK Push

  → AMOUNT: deposit amount configured by admin

  → RECEIPT: stored in R2, linked to lease

Step 9 (System):   Mark unit as Occupied, create Subscriber record, issue tenant welcome pack

Step 10 (System):  Schedule first rent reminder (3 days before payment date)

```



**LangoPay Calls:**

- `pay_bill` → deposit collection (STK Push to tenant)

- `check_transaction` → verify deposit receipt



**Data Written:**

- `lease_agreements` (unit, tenant, terms, signed_at, deposit_receipt)

- `subscribers` (tenant profile, unit assignment, access policies)

- `workflow_instances` (audit trail of all onboarding steps)



---



#### `re.rent-collection` — Rent Collection Workflow



**Trigger Intents:** "Pay rent", "Lipa kodi", "Rent payment", "Pay housing"

Also triggered by: Scheduled reminder job (3 days before due date)



**Actor:** Subscriber (tenant) self-service



**Workflow Steps:**



```

Step 1 (System):   Resolve subscriber identity from MSISDN → look up unit, current rent amount, any arrears

Step 2 (Agent):    "Your rent for April is KES 25,000. You have KES 2,000 outstanding from March. 

                    Total due: KES 27,000 to Greenpark Apts paybill 456789, Ref: UNIT-3B.

                    Shall I send the M-Pesa prompt? (Reply Ndiyo/Ndio/Yes)"

Step 3 (Tenant):   Confirms payment

Step 4 (System):   A2A → LangoPay STK Push

  → AMOUNT: current + arrears

  → PAYBILL: landlord's configured M-Pesa paybill

  → REFERENCE: unit/tenant identifier

Step 5 (System):   On callback success → mark period as PAID, credit arrears

Step 6 (System):   Send receipt confirmation to tenant: "✅ KES 27,000 received. Your April rent is paid in full. Receipt: MXY456"

Step 7 (System):   Update admin dashboard — reconcile against expected receipts

Step 8 (System):   If outstanding balance remains after payment date + 3 days → trigger late fee policy (if configured)

```



**LangoPay Calls:**

- `pay_bill` → STK Push for rent

- `pay_bill` → STK Push for arrears if split payment



**Scheduled Jobs:**

- T-3 days: "Reminder: Your April rent of KES 25,000 is due on 1st April."

- T-0 (due date): "Today is your rent due date. Type 'pay rent' to pay now."

- T+3 days: "Your rent is 3 days overdue. Please pay KES 25,000 to avoid late fee."



---



#### `re.maintenance` — Maintenance Management



**Trigger Intents:** "There is a problem", "Report issue", "Fix the water", "Umeme imekufa" (power is out), "Tap is leaking"



**Actor:** Subscriber (tenant) initiates; Admin manages resolution



**Workflow Steps:**



```

Step 1 (Tenant):   Reports issue in natural language — NLP extracts: type, location, urgency text

Step 2 (Agent):    Confirms issue: "You've reported: Water leak in kitchen. Is this an emergency? Reply Urgent/Normal"

Step 3 (System):   Creates maintenance_request record — assigns ticket number: MR-2026-0234

Step 4 (Admin):    Admin notified via WhatsApp: "New maintenance request MR-2026-0234: Water leak, Unit 3B, Jane Doe"

Step 5 (Admin):    Admin assigns technician (from registered technician pool) and estimated date

Step 6 (System):   Notifies tenant: "Technician John will visit on Thursday 14 March, 9am–1pm. Reply CONFIRM or suggest another time."

Step 7 (Tenant):   Confirms or reschedules

Step 8 (System):   Day-of reminder sent to both technician (via SMS/WhatsApp) and tenant

Step 9 (System):   Post-resolution: tenant asked to confirm resolution via rating (1-5 stars in chat)

Step 10 (Admin):   If repair cost → Admin can trigger B2C payment to technician via LangoPay

```



**LangoPay Calls:**

- `send_mpesa` → B2C to technician for repair work (Phase 2)



---



#### `re.lease-management` — Lease Management



**Trigger Intents (Admin):** "Renew lease for unit 3B", "Send termination notice", "Update rent for unit 5A"



**Workflow Steps:**



```

Renewal Flow:

Step 1 (System):   Auto-trigger 60 days before lease expiry: notify admin and tenant of upcoming expiry

Step 2 (Admin):    Admin configures renewal terms (new rent amount, new lease period)

Step 3 (System):   Generate renewal offer PDF — send to tenant for review

Step 4 (Tenant):   Tenant accepts or negotiates via chat

Step 5 (System):   On acceptance: request deposit top-up if rent increased → LangoPay STK

Step 6 (System):   Generate new signed lease, archive old lease in R2



Termination Flow:

Step 1 (Admin):    Initiates termination notice for unit

Step 2 (System):   Generate formal termination notice per Kenyan Rent Restriction Act requirements

Step 3 (System):   Send to tenant with required notice period (30/60 days per lease terms)

Step 4 (System):   On vacancy: trigger move-out inspection request, calculate deposit refund

Step 5 (System):   Admin approves deposit refund amount → LangoPay B2C to tenant

```



**LangoPay Calls:**

- `pay_bill` → top-up deposit on renewal

- `send_mpesa` → B2C deposit refund to tenant on move-out



---



#### `re.analytics` — Property Analytics (Admin Only)



**Trigger Intents:** "Show me occupancy", "Revenue this month", "Who hasn't paid", "Arrears report"



Single-turn agent — queries D1 for aggregated data, returns formatted report in chat or triggers PDF generation to R2.



**Reports Available:**

- Occupancy rate (% units occupied vs vacant)

- Rent collection rate (% units paid vs outstanding)

- Arrears aging (< 30 days, 30–60, 60–90, 90+ days overdue)

- Revenue per unit / per property

- Maintenance issue backlog (open, in-progress, resolved)

- Tenant retention rate (% renewals vs terminations)



---



### 5.2 Hospitality Domain Suite



**Target Customer (T2):** Hotels, guesthouses, Airbnb operators, conference venues, resorts



**Target Subscriber (T3):** Hotel guests, event bookers, corporate travel managers



---



#### Hospitality — Sub-Agents



| Sub-Agent ID | Name | Class | Workflow Type |

|---|---|---|---|

| `hosp.booking` | Booking & Reservation | SUBSCRIBER + ADMIN | MULTI_TURN |

| `hosp.checkin` | Check-In Management | SUBSCRIBER + ADMIN | MULTI_TURN |

| `hosp.checkout` | Check-Out & Billing | SUBSCRIBER + ADMIN | SINGLE_TURN |

| `hosp.concierge` | Guest Concierge | SUBSCRIBER | MULTI_TURN |

| `hosp.housekeeping` | Housekeeping Management | ADMIN_ONLY | SINGLE_TURN |

| `hosp.room-service` | Room Service Orders | SUBSCRIBER | MULTI_TURN |

| `hosp.events` | Events & Conference Booking | ADMIN + SUBSCRIBER | LONG_RUNNING |

| `hosp.reviews` | Guest Feedback & Reviews | SUBSCRIBER | SINGLE_TURN |

| `hosp.analytics` | Revenue & Occupancy Analytics | ADMIN_ONLY | SINGLE_TURN |



**Key Workflows:**



**`hosp.booking` — Full Booking Flow:**

```

1. Guest inquires about availability (dates, room type, guests)

2. Agent queries property availability DB → shows options with prices, photos (R2 links)

3. Guest selects room → Agent confirms: "Standard Double, 14-16 March, KES 9,000/night. 2 nights = KES 18,000. Confirm?"

4. Guest confirms → LangoPay STK Push for 50% deposit (KES 9,000)

5. On payment success: assign room, create booking record, send confirmation with booking ref

6. T-24h: "Your check-in is tomorrow at 2PM. Your room is 204. Check-in via: [link]?"

```



**`hosp.checkout` — Checkout & Final Billing:**

```

1. Guest messages "checkout" or system auto-triggers on departure date

2. Agent compiles final bill: room nights + extras (room service, minibar)

3. If balance due → LangoPay STK Push for remainder

4. On payment → generate invoice PDF, archive in R2, send to guest

5. Request NPS score (1-5 stars) → feed into analytics

```



**LangoPay Calls per sub-agent:**

- `hosp.booking`: STK Push (deposit)

- `hosp.checkout`: STK Push (balance), optionally B2C (refund for early checkout prepay)

- `hosp.room-service`: STK Push for room service if not on room account

- `hosp.events`: STK Push (deposit + final payment)



---



### 5.3 Healthcare Domain Suite



**Target Customer (T2):** Clinics, hospitals, labs, dental practices, pharmacies, telehealth providers



**Target Subscriber (T3):** Patients, caregivers, corporate medical administrators



---



#### Healthcare — Sub-Agents



| Sub-Agent ID | Name | Class | Workflow Type |

|---|---|---|---|

| `health.booking` | Appointment Booking | SUBSCRIBER | MULTI_TURN |

| `health.registration` | Patient Registration | SUBSCRIBER | LONG_RUNNING |

| `health.billing` | Billing & Co-Payments | SUBSCRIBER | SINGLE_TURN |

| `health.prescription` | Prescription Management | SUBSCRIBER + ADMIN | SINGLE_TURN |

| `health.results` | Lab Results Delivery | SUBSCRIBER | SINGLE_TURN |

| `health.insurance` | NHIF/SHA Insurance Claims | SUBSCRIBER + ADMIN | MULTI_TURN |

| `health.pharmacy` | Pharmacy Orders & Delivery | SUBSCRIBER | MULTI_TURN |

| `health.referral` | Specialist Referrals | ADMIN_ONLY | MULTI_TURN |

| `health.reminders` | Medication & Appointment Reminders | SUBSCRIBER | SINGLE_TURN |

| `health.analytics` | Clinical & Revenue Analytics | ADMIN_ONLY | SINGLE_TURN |



**Key Workflow — `health.booking`:**

```

1. Patient: "I need to see a doctor for fever and headache"

2. NLP classifies: General Consultation — triage: STANDARD (not emergency)

3. Agent shows: next available slots for Dr. Omondi (General Practitioner): Mon 2pm, Tue 9am, Tue 3pm

4. Patient selects slot

5. Agent: "Consultation fee is KES 1,500. NHIF cover? Reply Yes/No"

6. If NHIF: verify NHIF membership → calculate patient co-pay

7. STK Push for patient co-pay or full fee

8. Booking confirmed with slot, doctor name, instructions ("arrive 15 min early, bring ID and NHIF card")

9. Reminder T-24h and T-2h

10. Post-appointment: prescription delivered via chat, feedback requested

```



**Key Workflow — `health.insurance` (NHIF/SHA claim):**

```

1. After care episode: claim package assembled from treatment codes, services rendered

2. NHIF API queried for eligibility and benefit limits

3. Claim submitted electronically

4. Patient notified of what was covered vs out-of-pocket

5. Co-pay collected via LangoPay if due

6. Claim status tracked, patient updated on reimbursement timeline

```



---



### 5.4 Finance & SACCO Domain Suite



**Target Customer (T2):** SACCOs (Savings & Credit Cooperatives), MFIs (Microfinance Institutions), investment clubs, rural banks, church finance groups



**Target Subscriber (T3):** SACCO members, loan applicants, savings group members



---



#### Finance/SACCO — Sub-Agents



| Sub-Agent ID | Name | Class | Workflow Type |

|---|---|---|---|

| `fin.member-registration` | Member Registration & KYC | ADMIN + SUBSCRIBER | LONG_RUNNING |

| `fin.savings` | Savings Deposits & Withdrawals | SUBSCRIBER | SINGLE_TURN |

| `fin.loan-application` | Loan Application & Scoring | SUBSCRIBER | LONG_RUNNING |

| `fin.loan-repayment` | Loan Repayments & Schedules | SUBSCRIBER | SINGLE_TURN |

| `fin.dividends` | Dividend & Interest Payments | ADMIN_ONLY | LONG_RUNNING |

| `fin.statements` | Member Statements | SUBSCRIBER | SINGLE_TURN |

| `fin.compliance` | CBK/SASRA Regulatory Reporting | ADMIN_ONLY | LONG_RUNNING |

| `fin.bulk-disbursement` | Bulk Payouts (Loans, Dividends) | ADMIN_ONLY | LONG_RUNNING |

| `fin.analytics` | Portfolio & Risk Analytics | ADMIN_ONLY | SINGLE_TURN |



**Key Workflow — `fin.loan-application`:**

```

Step 1 (Member): "I want to apply for a loan of KES 50,000"

Step 2 (Agent):  Collect purpose, repayment period preference, guarantors

Step 3 (System): Credit scoring: 

  - Member's savings history (months active, avg balance)

  - Existing loans (loan:share ratio check against SACCO policy)

  - M-Pesa transaction velocity (via consent-based Daraja Account Balance check)

  - Guarantor confirmation (send guarantor WhatsApp request for consent)

Step 4 (System): Score generated → auto-approve/decline or escalate to loan committee

Step 5 (Committee): Vote recorded (can be done in WhatsApp — each committee member gets link)

Step 6 (Admin): Approval triggers bulk disbursement via LangoPay B2C to member

Step 7 (System): Generate loan agreement, repayment schedule, store in R2

Step 8 (System): Set up recurring monthly repayment reminders

```



**Key Workflow — `fin.bulk-disbursement` (Annual dividends):**

```

Step 1 (Admin):   "Pay annual dividends — approve dividend run"

Step 2 (System):  Pull member register + dividend calculation from D1

Step 3 (Admin):   Review total payout amount and member list → confirm

Step 4 (System):  LangoPay `bulk_payroll` B2C → disburse to all members' M-Pesa simultaneously

Step 5 (System):  Track success/failures per member, retry failed disbursements

Step 6 (System):  Generate disbursement report, notify board, archive evidence

```



---



### 5.5 Retail Domain Suite



**Target Customer (T2):** WhatsApp-commerce merchants, retail shops, superettes, fashion stores, electronics dealers



**Target Subscriber (T3):** Customers, repeat buyers, wholesale buyers



---



#### Retail — Sub-Agents



| Sub-Agent ID | Name | Class | Workflow Type |

|---|---|---|---|

| `retail.catalogue` | Product Catalogue & Search | SUBSCRIBER | SINGLE_TURN |

| `retail.cart` | Cart & Order Management | SUBSCRIBER | MULTI_TURN |

| `retail.checkout` | Checkout & Payment | SUBSCRIBER | SINGLE_TURN |

| `retail.fulfillment` | Order Fulfillment & Dispatch | ADMIN_ONLY | MULTI_TURN |

| `retail.delivery-tracking` | Delivery Tracking | SUBSCRIBER | SINGLE_TURN |

| `retail.returns` | Returns & Refunds | SUBSCRIBER + ADMIN | MULTI_TURN |

| `retail.loyalty` | Loyalty & Rewards | SUBSCRIBER | SINGLE_TURN |

| `retail.inventory` | Inventory Management | ADMIN_ONLY | SINGLE_TURN |

| `retail.analytics` | Sales & Conversion Analytics | ADMIN_ONLY | SINGLE_TURN |



**Key Workflow — WhatsApp Commerce Checkout:**

```

1. Customer: "Show me your jeans under KES 3,000"

2. Catalogue sub-agent: queries product DB → returns formatted list with images (R2 links via WhatsApp media)

3. Customer: "I want the dark blue size 32"

4. Cart sub-agent: adds to cart, confirms availability (checks inventory)

5. Checkout sub-agent: "Your order: Dark Blue Jeans 32 = KES 2,800. Delivery to Ngumo = KES 150. Total: KES 2,950. Pay now?"

6. LangoPay STK Push → KES 2,950

7. On confirmed payment: create order, trigger fulfillment workflow

8. Customer gets: "✅ Order #ORD-1241 confirmed! Delivery in 1-2 days. Track: type TRACK 1241"

```



---



### 5.6 Agriculture Domain Suite



**Target Customer (T2):** Agri-input dealers, cooperatives, commodity traders, farm aggregators, SHG (Self-Help Groups)



**Target Subscriber (T3):** Small-hold farmers, pastoralists, agri-input buyers



---



#### Agriculture — Sub-Agents



| Sub-Agent ID | Name | Class | Workflow Type |

|---|---|---|---|

| `agri.market-prices` | Market Prices & Commodity Intel | SUBSCRIBER | SINGLE_TURN |

| `agri.input-orders` | Agri-Input Orders & Payments | SUBSCRIBER | MULTI_TURN |

| `agri.produce-sale` | Produce Sale & Offtake | SUBSCRIBER + ADMIN | MULTI_TURN |

| `agri.weather-advisory` | Weather & Planting Advisory | SUBSCRIBER | SINGLE_TURN |

| `agri.credit` | Farm Input Credit | SUBSCRIBER | LONG_RUNNING |

| `agri.insurance` | Crop Insurance | SUBSCRIBER | LONG_RUNNING |

| `agri.bulk-payment` | Cooperative Bulk Payments | ADMIN_ONLY | LONG_RUNNING |

| `agri.traceability` | Produce Traceability | ADMIN_ONLY | MULTI_TURN |



**Key Workflow — `agri.produce-sale` (Farmer sells to aggregator):**

```

1. Farmer: "Ninapenda kuuza mahindi 200kg" (I want to sell 200kg of maize)

2. Agent queries current farmgate price → "Current price: KES 45/kg. 200kg = KES 9,000. Aggregator: Twiga Foods"

3. Farmer confirms → Aggregator notified for collection

4. On collection confirmed: LangoPay B2C → KES 9,000 disbursed to farmer's M-Pesa instantly

5. Receipt generated with produce details, weighbridge ref, and M-Pesa receipt

```



**Key Use Case — USSD for low-connectivity farmers:**

USSD is the primary channel for rural agricultural users. The Agriculture sub-agents must be designed for USSD-compatible flat flows — maximum 4 screens, numeric menu selections, Swahili as default.



---



### 5.7 Education Domain Suite



**Target Customer (T2):** Schools, colleges, tutoring centers, vocational training institutes, online course providers



**Target Subscriber (T3):** Students, parents/guardians, corporate training administrators



---



#### Education — Sub-Agents



| Sub-Agent ID | Name | Class | Workflow Type |

|---|---|---|---|

| `edu.enrollment` | Student Enrollment & Admission | SUBSCRIBER + ADMIN | LONG_RUNNING |

| `edu.fee-payment` | School Fees Payment | SUBSCRIBER | SINGLE_TURN |

| `edu.fee-balance` | Fee Balance & Statement | SUBSCRIBER | SINGLE_TURN |

| `edu.results` | Academic Results Delivery | SUBSCRIBER | SINGLE_TURN |

| `edu.attendance` | Attendance Notifications | ADMIN → SUBSCRIBER | SINGLE_TURN |

| `edu.library` | Library & Resource Access | SUBSCRIBER | SINGLE_TURN |

| `edu.timetable` | Class Timetables & Schedules | SUBSCRIBER | SINGLE_TURN |

| `edu.certificates` | Certificate & Transcript Requests | SUBSCRIBER | MULTI_TURN |

| `edu.analytics` | Enrollment & Revenue Analytics | ADMIN_ONLY | SINGLE_TURN |



**Key Workflow — `edu.fee-payment`:**

```

1. Parent: "Pay school fees for James Mwangi — Form 3"

2. System resolves: James Mwangi, Form 3B, Balance: KES 15,400 (Term 2 fees outstanding)

3. Agent: "Term 2 fees for James Mwangi (Adm: KPS-2341): KES 15,400 to Kenyatta Primary School, paybill 123456, Ref: KPS-2341. Send M-Pesa prompt?"

4. Parent confirms → STK Push

5. On payment: school notified, payment posted to student ledger, receipt sent to parent

```



**Key workflow — `edu.attendance` (Push notification):**

This is a **push-out sub-agent** — initiated by admin action, not by subscriber request.

```

Admin action → mark student absent → System triggers WhatsApp to registered parent:

"Dear Mr. Mwangi, James (Form 3B) was absent today, 12 March 2026. Please call the school: 0722XXXXXX."

```



---



### 5.8 HR & Staffing Domain Suite



**Target Customer (T2):** SMEs with staff, staffing agencies, logistics companies, construction firms, hospitality groups



**Target Subscriber (T3):** Employees, casual workers, contractors



---



#### HR & Staffing — Sub-Agents



| Sub-Agent ID | Name | Class | Workflow Type |

|---|---|---|---|

| `hr.onboarding` | Employee Onboarding | ADMIN + SUBSCRIBER | LONG_RUNNING |

| `hr.payroll` | Payroll Processing & Disbursement | ADMIN_ONLY | LONG_RUNNING |

| `hr.leave` | Leave Application & Approval | SUBSCRIBER + ADMIN | MULTI_TURN |

| `hr.advance` | Salary Advance Requests | SUBSCRIBER | MULTI_TURN |

| `hr.performance` | Performance Reviews | ADMIN + SUBSCRIBER | LONG_RUNNING |

| `hr.offboarding` | Offboarding & Final Pay | ADMIN_ONLY | LONG_RUNNING |

| `hr.compliance` | NSSF/NHIF/PAYE Compliance | ADMIN_ONLY | LONG_RUNNING |

| `hr.analytics` | Headcount & Cost Analytics | ADMIN_ONLY | SINGLE_TURN |



**Key Workflow — `hr.payroll`:**

```

Step 1 (Admin): "Process payroll for March 2026"

Step 2 (System): Pull employee register, hours worked (if hourly), deductions (NSSF, NHIF, PAYE)

Step 3 (Admin): Review payroll summary → approve

Step 4 (System): LangoPay `bulk_payroll` B2C → disburse net pay to all employee M-Pesa numbers simultaneously

Step 5 (System): Generate payslips → send to each employee via WhatsApp

Step 6 (System): Generate PAYE/NSSF/NHIF remittance schedules

Step 7 (System): Alert admin of KRA remittance due dates

```



**`hr.advance` — Salary Advance (Subscriber-facing):**

```

1. Employee: "Naomba advance ya KES 5,000" (I'm requesting an advance of KES 5,000)

2. Policy check: employee salary × max advance %, outstanding advances, days since last advance

3. If approved: route to manager for WhatsApp one-tap approval

4. On manager approval: LangoPay B2C → KES 5,000 disbursed immediately

5. Deducted from next payroll automatically

```



---



### 5.9 Logistics Domain Suite



**Target Customer (T2):** Last-mile delivery companies, courier services, freight forwarders, boda-boda/tuktuk fleets, e-commerce fulfillment



**Target Subscriber (T3):** Customers expecting deliveries, drivers/riders, consignees



---



#### Logistics — Sub-Agents



| Sub-Agent ID | Name | Class | Workflow Type |

|---|---|---|---|

| `logi.booking` | Delivery Booking | SUBSCRIBER | MULTI_TURN |

| `logi.dispatch` | Driver Dispatch & Assignment | ADMIN_ONLY | MULTI_TURN |

| `logi.tracking` | Real-Time Delivery Tracking | SUBSCRIBER | SINGLE_TURN |

| `logi.cod-collection` | Cash-on-Delivery Collection | SUBSCRIBER | SINGLE_TURN |

| `logi.driver-payout` | Driver/Rider Earnings Payout | ADMIN_ONLY | LONG_RUNNING |

| `logi.dispute` | Delivery Disputes & Claims | SUBSCRIBER + ADMIN | MULTI_TURN |

| `logi.fleet-management` | Fleet & Driver Management | ADMIN_ONLY | MULTI_TURN |

| `logi.analytics` | Route & Revenue Analytics | ADMIN_ONLY | SINGLE_TURN |



**Key Workflow — `logi.cod-collection`:**

```

Driver arrives at delivery address → messages "Delivered order DEL-8823"

System activates COD sub-agent:

1. Lookup order: DEL-8823 → Customer: Jane Kariuki, Amount: KES 2,400

2. Driver shares confirmation → System sends STK Push to customer: "Please pay KES 2,400 for your delivery from QuickMart"

3. Customer enters PIN → payment confirmed

4. Driver notified: "Payment received. ✅ DEL-8823 completed."

5. Driver's commission (KES 200) queued for daily payout run

```



---



### 5.10 Legal Domain Suite



**Target Customer (T2):** Law firms, legal aid organizations, conveyancing practices, contract drafting services



**Target Subscriber (T3):** Individual clients, corporate legal administrators



---



#### Legal — Sub-Agents



| Sub-Agent ID | Name | Class | Workflow Type |

|---|---|---|---|

| `legal.intake` | Client Intake & Conflict Check | ADMIN + SUBSCRIBER | LONG_RUNNING |

| `legal.billing` | Legal Billing & Retainer Collection | SUBSCRIBER + ADMIN | SINGLE_TURN |

| `legal.document` | Document Generation & Review | SUBSCRIBER + ADMIN | MULTI_TURN |

| `legal.appointments` | Consultation Scheduling | SUBSCRIBER | MULTI_TURN |

| `legal.case-updates` | Case Status Updates | SUBSCRIBER | SINGLE_TURN |

| `legal.compliance` | LSK/Regulatory Compliance Reporting | ADMIN_ONLY | LONG_RUNNING |

| `legal.analytics` | Billing & Case Analytics | ADMIN_ONLY | SINGLE_TURN |



---



## 6. A2A Topology with Sub-Agents



### 6.1 Full Topology Diagram



```

EXTERNAL CHANNELS

WhatsApp / Telegram / USSD / Web

           │

           ▼

┌─────────────────────────────────────────────────────────────────────┐

│              CLOUDFLARE WORKERS — WEBHOOK GATEWAY                   │

│  Intent detection → Domain routing → Tenant/Subscriber resolution   │

└─────────────────────────────┬───────────────────────────────────────┘

                              │

          ┌───────────────────┼────────────────────┐

          ▼                   ▼                    ▼

┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐

│  REAL ESTATE     │ │  HOSPITALITY     │ │  HEALTHCARE      │

│  ORCHESTRATOR    │ │  ORCHESTRATOR    │ │  ORCHESTRATOR    │

│  (Durable Object)│ │  (Durable Object)│ │  (Durable Object)│

└────────┬─────────┘ └────────┬─────────┘ └────────┬─────────┘

         │                    │                     │

         │ Internal A2A (JWT) │                     │

    ┌────┴────┐          ┌────┴────┐           ┌────┴────┐

    ▼         ▼          ▼         ▼            ▼         ▼

[re.rent]  [re.maint] [hosp.book][hosp.co] [health.appt][health.bill]

    │                    │                     │

    │  External A2A (OAuth2 scoped token)      │

    └────────────────────┴─────────────────────┘

                         │

                         ▼

            ┌────────────────────────┐

            │   LANGOPAY AGENT       │

            │   (A2A Server)         │

            │   api.langopay.co/a2a  │

            └────────────┬───────────┘

                         │

                         ▼

            ┌────────────────────────┐

            │   SAFARICOM DARAJA    │

            │   STK Push / B2C /     │

            │   Paybill / etc.       │

            └────────────────────────┘

```



### 6.2 A2A Message Enrichment for Sub-Agents



When a sub-agent delegates to LangoPay, the A2A task payload is enriched beyond the basic "collect payment" instruction. It now carries:



```jsonc

{

  "method": "message/send",

  "params": {

    "message": {

      "parts": [{

        "text": "Collect KES 25,000 rent from 0712345678 via paybill 456789, reference UNIT-3B"

      }]

    },

    "metadata": {

      "tenant_id": "greenpark-apartments",

      "agent_id": "re.rent-collection",

      "workflow_instance_id": "wf-2026-03-001234",  // NEW

      "sub_agent_id": "re.rent-collection",           // NEW

      "subscriber_id": "sub_jane_kariuki_3b",         // NEW

      "domain_context": {                             // NEW

        "unit": "3B",

        "lease_id": "ls-2024-001",

        "period": "2026-04",

        "arrears": 2000

      },

      "transaction_ref": "RENT-UNIT3B-202604"

    }

  }

}

```



LangoPay echoes `workflow_instance_id` in its callback payload so the sub-agent can resume its workflow state on payment confirmation.



---



## 7. Identity and Access Model (3-Tier)



### 7.1 Identity Entities



```

platform                  (Kynes.ai)

    └── tenants           (SME/Business — T2 — pays Kynes SaaS fee)

          └── subscribers (End Users — T3 — customers/tenants/patients of SME)

                └── channel_identities (MSISDN, wa_id, tg_user_id per subscriber)

```



### 7.2 New: `subscribers` Table (conceptual)



| Column | Type | Description |

|---|---|---|

| `id` | UUID | Subscriber ID |

| `tenant_id` | FK → tenants | The SME who owns this subscriber relationship |

| `full_name` | string | Full name (collected at subscription/onboarding) |

| `national_id` | encrypted string | National ID (for KYC, stored encrypted) |

| `kyc_status` | enum | `PENDING`, `VERIFIED`, `BLOCKED` |

| `kyc_provider_ref` | string | Smile Identity reference |

| `subscription_tier` | enum | `BASIC`, `PREMIUM` |

| `subscription_status` | enum | `ACTIVE`, `SUSPENDED`, `CHURNED` |

| `subscription_created_at` | timestamp | When subscriber joined |

| `domain_metadata` | JSONB | Domain-specific data (e.g., unit number for RE, student ID for EDU) |

| `created_at`, `updated_at` | timestamps | Audit fields |



### 7.3 Access Control Matrix (Role → Sub-Agent Access)



| Role | Description | Example | Sub-Agent Access |

|---|---|---|---|

| `PLATFORM_ADMIN` | Kynes.ai staff | Engineering, compliance team | All domains, all sub-agents, all tenants |

| `TENANT_ADMIN` | SME business owner | Landlord, hotel manager | All sub-agents in their domain (admin + subscriber types) |

| `TENANT_MANAGER` | Delegated manager | Property manager, front desk manager | Subset of admin sub-agents (configured by TENANT_ADMIN) |

| `SUBSCRIBER_PREMIUM` | Paying end-user subscriber | Tenant with Premium plan | All SUBSCRIBER_FACING sub-agents + premium extras |

| `SUBSCRIBER_BASIC` | Free end-user subscriber | Tenant on Basic plan | Core SUBSCRIBER_FACING sub-agents only |

| `AGENT_SERVICE` | Internal sub-agent calling another | Rent sub-agent calling LangoPay | Payment scope only (`payment:create`, `payment:status`) |



### 7.4 Subscriber KYC Policy



Subscriber KYC requirements are tiered by transaction risk:



| Action | KYC Level Required | Justification |

|---|---|---|

| Subscribe and send inquiries | None | No payment, no risk |

| Pay up to KES 1,000 via STK Push | Phone number verification only | Low value |

| Pay KES 1,000 – 70,000 via STK Push | Name + national ID (Smile Identity Tier 1) | CBK AML threshold |

| Pay above KES 70,000 | Full KYC: ID + selfie (Smile Identity Tier 2) | CBK enhanced due diligence |

| Receive B2C disbursement (any amount) | Name + national ID | Payment to individual requires KYC |



---



## 8. Data Model Extensions



### 8.1 New Tables Required



```sql

-- Domain agent registry (one per domain per tenant)

domain_agents (

  id UUID PRIMARY KEY,

  tenant_id UUID REFERENCES tenants(id),

  domain VARCHAR(50),  -- 'real_estate', 'hospitality', etc.

  config JSONB,        -- domain-specific config (properties, paybills, etc.)

  status VARCHAR(20),  -- ACTIVE, SUSPENDED, DRAFT

  created_at TIMESTAMP,

  updated_at TIMESTAMP

)



-- Sub-agent registry per domain

sub_agents (

  id UUID PRIMARY KEY,

  domain_agent_id UUID REFERENCES domain_agents(id),

  sub_agent_type VARCHAR(100),  -- 're.rent-collection', 'hosp.booking', etc.

  enabled BOOLEAN DEFAULT TRUE,

  config JSONB,    -- sub-agent specific config

  created_at TIMESTAMP

)



-- End-user subscribers

subscribers (

  id UUID PRIMARY KEY,

  tenant_id UUID REFERENCES tenants(id),

  domain_agent_id UUID REFERENCES domain_agents(id),

  full_name VARCHAR(255),

  msisdn VARCHAR(15),    -- primary identity anchor

  national_id_encrypted TEXT,

  kyc_status VARCHAR(20),

  kyc_provider_ref VARCHAR(100),

  subscription_tier VARCHAR(20) DEFAULT 'BASIC',

  subscription_status VARCHAR(20) DEFAULT 'ACTIVE',

  domain_metadata JSONB,

  created_at TIMESTAMP,

  updated_at TIMESTAMP

)



-- Subscriber channel identity mappings

subscriber_channel_identities (

  id UUID PRIMARY KEY,

  subscriber_id UUID REFERENCES subscribers(id),

  channel VARCHAR(20),   -- 'whatsapp', 'telegram', 'ussd', 'web'

  channel_user_id VARCHAR(100),  -- wa_id, tg_user_id, etc.

  verified BOOLEAN DEFAULT FALSE,

  created_at TIMESTAMP

)



-- Multi-step workflow instances

workflow_instances (

  id UUID PRIMARY KEY,

  tenant_id UUID REFERENCES tenants(id),

  sub_agent_id UUID REFERENCES sub_agents(id),

  initiator_type VARCHAR(20),  -- 'subscriber' or 'admin'

  initiator_id UUID,

  current_step_index INTEGER DEFAULT 0,

  total_steps INTEGER,

  state VARCHAR(30),  -- ACTIVE, AWAITING_INPUT, COMPLETED, FAILED, EXPIRED

  step_results JSONB, -- accumulated step outputs

  context JSONB,     -- domain-specific workflow payload

  started_at TIMESTAMP,

  last_activity_at TIMESTAMP,

  expires_at TIMESTAMP,

  completed_at TIMESTAMP

)



-- Domain entity registries (per-tenant business data)

-- Examples: properties for RE, rooms for hospitality, products for retail

domain_entities (

  id UUID PRIMARY KEY,

  tenant_id UUID REFERENCES tenants(id),

  domain VARCHAR(50),

  entity_type VARCHAR(50),  -- 'property', 'unit', 'room', 'product', etc.

  entity_data JSONB,  -- all entity-specific fields

  status VARCHAR(20),

  created_at TIMESTAMP,

  updated_at TIMESTAMP

)



-- Subscriber subscriptions (entry + tier tracking)

subscriptions (

  id UUID PRIMARY KEY,

  subscriber_id UUID REFERENCES subscribers(id),

  domain_agent_id UUID REFERENCES domain_agents(id),

  tier VARCHAR(20),

  billing_cycle VARCHAR(20),  -- 'monthly', 'annual', 'free'

  price_kes INTEGER DEFAULT 0,

  active_from TIMESTAMP,

  active_until TIMESTAMP,

  cancelled_at TIMESTAMP

)

```



### 8.2 Modified Tables



| Table | Change | Reason |

|---|---|---|

| `users` | Add `user_type: ENUM('platform_admin', 'tenant_admin', 'tenant_manager', 'subscriber')` | Distinguish T2 operators from T3 subscribers |

| `payment_intents` | Add `workflow_instance_id FK`, `sub_agent_id FK`, `subscriber_id FK` | Link payments back to workflow and subscriber context |

| `audit_log` | Add `subscriber_id` field | Audit subscriber actions separately from admin actions |

| `channel_identities` | Add `entity_type: ENUM('user', 'subscriber')` | Channel identities now belong to both SME users (admins) and subscribers |



---



## 9. Workflow Engine Design



### 9.1 The Workflow Engine



The **Workflow Engine** is a Cloudflare Worker + Durable Object pair responsible for:



1. **Creating** a workflow instance when a sub-agent is triggered

2. **Persisting** step results and context as steps complete

3. **Resuming** workflows after user inactivity, channel switches, or async callbacks (e.g., KYC result arrives hours later)

4. **Expiring** stale workflows and notifying users

5. **Triggering** scheduled flows (rent reminders, lease expiry alerts)



```

WorkflowEngine (Worker)

  ├── POST /workflows               → Create new workflow instance

  ├── POST /workflows/:id/step      → Advance workflow to next step

  ├── POST /workflows/:id/resume    → Resume from async event (payment callback, KYC result)

  ├── GET  /workflows/:id           → Status query

  └── DELETE /workflows/:id        → Cancel/expire



WorkflowSubAgentDO (per active instance)

  ├── Holds step state in memory during active session

  ├── Writes to D1 on every step completion (durability)

  ├── Sets alarms for timeout/expiry moments

  └── Publishes status events to Workflows KV for orchestrator polling

```



### 9.2 Workflow Step Types



| Step Type | Description | Example |

|---|---|---|

| `USER_INPUT` | Wait for user to provide information | "What is your national ID number?" |

| `AGENT_PROCESSING` | Autonomous system step — no user wait | Run KYC API call, calculate rent due |

| `ADMIN_APPROVAL` | Wait for admin to approve via their channel | Loan committee vote, manager leave approval |

| `PAYMENT` | Initiate payment via LangoPay and wait for callback | STK Push → await callback |

| `EXTERNAL_ASYNC` | Wait for external async result | KYC result (may take 30s–2h), NHIF eligibility response |

| `NOTIFICATION_OUT` | Emit notification without waiting for response | Send WhatsApp receipt, email confirmation |

| `SCHEDULED` | Trigger at a future point in time | Rent reminder 3 days before due date |



### 9.3 Workflow Durability and Channel Switches



A long-running workflow (e.g., tenant onboarding started on WhatsApp) can:

- **Pause and resume** — D1 persists the exact step the user is on; next message picks up where they left off

- **Channel switch** — Admin starts on WhatsApp, uploads signed lease document on Web portal (`/portal/workflows/:id`), system advances to next step

- **Survive backend restarts** — Durable Object uses `alarm()` API to schedule wake-ups; D1 is the authoritative state

- **Expire gracefully** — If no activity for configured TTL (e.g., 7 days for onboarding), workflow expires and tenant is notified to restart



### 9.4 Scheduled Workflows (Proactive Agents)



Sub-agents are not only reactive — they proactively initiate workflows on schedule:



| Domain | Scheduled Trigger | Action |

|---|---|---|

| Real Estate | T-3 days before rent due | Send rent reminder to tenant |

| Real Estate | T-60 days before lease expiry | Notify admin and tenant, initiate renewal discussion |

| Healthcare | T-24h and T-2h before appointment | Appointment reminder to patient |

| Finance/SACCO | Monthly repayment date | Send loan repayment reminder to member |

| HR | Payroll processing date | Alert admin to approve payroll run |

| Education | End of term | Send fee statement to parent |

| Retail | Item back in stock | Alert subscriber who was waitlisted |



Scheduled workflows are driven by **Cloudflare Cron Triggers** querying D1 and dispatching reminder jobs to the appropriate domain agent queues.



---



## 10. Subscription Service Architecture



### 10.1 Subscriber Onboarding Flow



```

┌─────────────────────────────────────────────────────────────────────┐

│  HOW A NEW SUBSCRIBER JOINS A DOMAIN AGENT                         │

│                                                                     │

│  1. SME Admin configures domain agent (properties, paybills, etc.) │

│                                                                     │

│  2. Admin generates invite via admin portal:                        │

│     - WhatsApp: unique link wa.me/254700XXXXX?text=JOIN-GCPARK      │

│     - USSD: *384*XXXX# (allocated code)                            │

│     - QR Code: downloadable for physical notice board               │

│     - Web: subscription form URL                                    │

│                                                                     │

│  3. End user accesses invite link (clicks WhatsApp link)            │

│                                                                     │

│  4. Subscriber Onboarding Sub-Agent activates:                     │

│     a. Collect name (and any domain-specific ID — unit no. etc.)   │

│     b. Verify phone number matches expected (OTP confirmation if   │

│        subscribing for a different person, e.g., parent for child)  │

│     c. KYC check (if payment threshold requires it)                 │

│     d. Terms & Privacy acceptance (logged for compliance)           │

│     e. Create subscriber record                                     │

│     f. Welcome message + service menu                               │

│                                                                     │

│  5. Subscriber is now active — every message from their number     │

│     is auto-resolved to their profile and domain context           │

└─────────────────────────────────────────────────────────────────────┘

```



### 10.2 Subscriber Access Menu (Real Estate Example)



When a subscribed tenant messages the agent without a specific intent:



```

🏠 Greenpark Apartments — Tenant Portal

Hi Jane! How can I help you?



1️⃣  Pay Rent

2️⃣  Report Maintenance Issue  

3️⃣  Check Balance & Statements

4️⃣  My Lease Details

5️⃣  Contact Property Manager



Reply with a number or just describe what you need.

```



### 10.3 Subscriber Data Isolation



Each subscriber's data is strictly isolated to:

- Their own payment history

- Their own workflow instances (maintenance requests, etc.)

- Their own domain entity (their unit, their room, their student record)



Subscribers cannot:

- See another subscriber's data

- Access admin-level sub-agents

- Access cross-tenant data



Isolation enforced at:

1. Query level: all D1 queries parameterized with `subscriber_id AND tenant_id`

2. Durable Object naming: `obj-key = tenant_id + subscriber_id + domain`

3. A2A token: subscriber-scoped tokens have `subscriber_id` claim, enforced by LangoPay middle-ware



### 10.4 Subscriber Billing Model



| Who | What They Pay | How |

|---|---|---|

| SME/Business (T2) | Kynes MAP SaaS monthly fee | Includes N subscribers (e.g., up to 100 on Basic plan) |

| SME/Business (T2) | Per-subscriber overage beyond plan cap | e.g., KES 30/month per extra subscriber |

| Subscriber (T3) — Premium tier | Kynes subscriber fee | e.g., KES 50/month billed by Kynes directly via M-Pesa recurring |

| Subscriber (T3) — Basic tier | Free to subscriber | Subsidized by SME plan |



**New Revenue Stream:** Per-subscriber fees from T3 are net new revenue not captured in the original model. At scale (1,000 SME clients × average 50 subscribers each = 50,000 subscribers × KES 50/month), this is **KES 2.5M/month (≈$19,000/month) of subscriber revenue** on top of current SaaS + transaction fee projections.



---



## 11. LangoPay Integration Points Per Sub-Agent



### 11.1 Complete Payment Map



| Domain | Sub-Agent | Payment Type | Direction | Daraja API | Phase |

|---|---|---|---|---|---|

| Real Estate | `re.rent-collection` | Rent STK Push | C2B | STK Push | V1 |

| Real Estate | `re.onboarding` | Deposit STK Push | C2B | STK Push | V1 |

| Real Estate | `re.lease-management` | Deposit refund | B2C | B2C | V2 |

| Real Estate | `re.maintenance` | Technician payout | B2C | B2C | V2 |

| Hospitality | `hosp.booking` | Deposit STK | C2B | STK Push | V1 |

| Hospitality | `hosp.checkout` | Balance payment + refund | C2B + B2C | STK + B2C | V1/V2 |

| Hospitality | `hosp.room-service` | Room service charge | C2B | STK Push | V2 |

| Healthcare | `health.billing` | Consultation co-pay | C2B | STK Push | V1 |

| Healthcare | `health.pharmacy` | Prescription payment | C2B | STK Push | V2 |

| Healthcare | `health.insurance` | Co-pay after NHIF | C2B | STK Push | V2 |

| Finance/SACCO | `fin.savings` | Savings deposit | C2B | STK Push | V1 |

| Finance/SACCO | `fin.loan-repayment` | Loan repayment | C2B | STK Push | V1 |

| Finance/SACCO | `fin.bulk-disbursement` | Loan disbursement | B2C | B2C Bulk | V2 |

| Finance/SACCO | `fin.dividends` | Dividend payout | B2C | B2C Bulk | V2 |

| Retail | `retail.checkout` | Purchase payment | C2B | STK Push | V1 |

| Retail | `retail.returns` | Refund | B2C | B2C | V2 |

| Agriculture | `agri.input-orders` | Input purchase | C2B | STK Push | V1 |

| Agriculture | `agri.produce-sale` | Farmer payout | B2C | B2C | V2 |

| Agriculture | `agri.bulk-payment` | Cooperative payout | B2C Bulk | B2C | V2 |

| Education | `edu.fee-payment` | School fees | C2B | STK Push | V1 |

| Education | `edu.enrollment` | Enrollment deposit | C2B | STK Push | V1 |

| HR | `hr.payroll` | Salary disbursement | B2C Bulk | B2C | V2 |

| HR | `hr.advance` | Salary advance | B2C | B2C | V2 |

| HR | `hr.compliance` | KRA tax remittance | C2B | Tax Remittance | V3 |

| Logistics | `logi.cod-collection` | COD collection | C2B | STK Push | V1 |

| Logistics | `logi.driver-payout` | Driver earnings | B2C Bulk | B2C | V2 |

| Legal | `legal.billing` | Retainer / invoice | C2B | STK Push | V1 |



### 11.2 Payment Volume Uplift



The sub-agent model **dramatically increases per-business payment frequency**:



| Current Model | Sub-Agent Model |

|---|---|

| Hospitality: 1 payment per booking | Hospitality: deposit + room service + checkout = 3 payments per stay |

| Real Estate: 1 rent payment/month/tenant | Real Estate: 1 rent + deposit top-up on renewal + 0.2 maintenance tech payouts avg = 1.4 payments/tenant/month |

| Education: 1 fee payment per term | Education: fees + enrollment deposit + materials + trips = 2.5 payments/student/term |

| HR: 1 payroll run/month | HR: payroll + advances (avg 1.2/5 staff/month) + contractor payments = 1.4 bulk runs/month |



**Conservative estimate:** Sub-agent model increases average payment events per deployeed domain agent by **2.3x**. At 314 SME clients in Year 2 × $220K LangoPay transaction revenue = subagent model projects $506K in LangoPay revenue in Year 2 (vs $220K without sub-agents).



---



## 12. Revenue Impact and Monetization



### 12.1 Revised Revenue Streams with Sub-Agent Model

> **Note:** The $752K Year 2 baseline matches the operating forecast in 08-yc-master-plan.md §5.1. The $1.07M figure below is the *modeled upside* if sub-agent domain suites achieve full adoption. The operating plan uses the conservative $752K baseline; sub-agent uplift is tracked as upside optionality.

| Revenue Stream | Current Model | Sub-Agent Model Addition |
|---|---|---|
| MAP SaaS — SME | $310K Year 2 | Unchanged base + $50K for domain suite premium SKUs |

| LangoPay Transaction Fees | $220K Year 2 | $506K Year 2 (2.3x multiplier from higher payment volume per client) |

| **NEW: Subscriber Fees (T3)** | $0 | $50K Year 2 (10K subscribers × KES 50/mo) |

| **NEW: Workflow Credits** | $0 | $30K Year 2 (complex workflow runs billed as agent credits) |

| **NEW: Domain Suite Tier Upsell** | — | SMEs upgrade to unlock sub-agents beyond basic tier |

| **TOTAL YEAR 2 UPLIFT** | $752K | **+$316K ≈ $1.07M (+42%)** |



### 12.2 Domain Suite Pricing Model



Each SME selects a **Domain Suite Tier** per domain they activate:



| Suite Tier | Price/Month | Sub-Agents Included | Subscribers Included |

|---|---|---|---|

| **Starter** | $29/mo | Core 3 sub-agents (payment, inquiry, notifications) | Up to 50 subscribers |

| **Growth** | $79/mo | Full sub-agent suite | Up to 500 subscribers |

| **Enterprise** | $199+/mo | Full suite + custom sub-agents | Unlimited subscribers |



This replaces the existing undifferentiated MAP SaaS tiers with domain-specific, value-anchored pricing that maps directly to the business workflows the SME runs.



---



## 13. Infrastructure Implications



### 13.1 New Cloudflare Resources Required



| Resource | Purpose | Scale Note |

|---|---|---|

| **New Durable Object namespace: `WorkflowDO`** | One DO per active workflow instance | Expected: 3–10 concurrent workflows per active SME; 50 SMEs = 150–500 concurrent DOs |

| **New D1 tables** | `domain_agents`, `sub_agents`, `subscribers`, `workflow_instances`, `domain_entities`, `subscriptions` | ~10MB per SME with 100 tenants over 12 months |

| **New KV namespace: `subscriber-sessions`** | Resolved subscriber identity cache (MSISDN → subscriber profile) | KV TTL: 1h; avoids D1 lookup on every message |

| **New Cloudflare Cron Triggers** | Scheduled workflow engine (rent reminders, lease alerts, payroll triggers) | Low compute cost; runs once/5min scanning D1 for due triggers |

| **New R2 bucket paths** | `/domain-entities/{tenant_id}/` for domain data (property photos, lease templates) | Zero egress on read for WhatsApp media links |



### 13.2 Durable Object Naming Conventions



> **Canonical source:** `03-worker-runtime-design.md §6.2` — use these formats in all code and documentation.



| DO Class | Key Format | Example |

|---|---|---|

| `DomainOrchestratorDO` | `{tenantId}:{domainId}:{userId}` | `t_abc123:real-estate:u_0712345678` |

| `WorkflowSubAgentDO` | `{tenantId}:{subAgentId}:{workflowId}` | `t_abc123:re.onboarding:wf_uuid-v4` |

| `CEOAgentDO` | `ceo:{tenantId}` | `ceo:t_abc123` |

| `DepartmentAgentDO` | `dept:{deptId}:{tenantId}` | `dept:finance:t_abc123` |



### 13.3 AWS Migration Trigger Adjustment



Sub-agents increase DO and D1 load per business. Adjust migration triggers:



| Phase | Updated Trigger | What Changes |

|---|---|---|

| Phase A (was: 5K daily txns) | **Now: 5K daily txns OR 500 concurrent workflow DOs** | Move workflow state DB to RDS PostgreSQL; keep orchestrator DOs on CF |

| Phase B | **Now: 50K daily txns OR 5K active subscribers** | Add SQS for scheduled workflow job queue (replaces CF Cron at scale) |



---



## 14. Implementation Roadmap



### Phase 1 — Foundation (Weeks 1–8)



**Goal:** Enable the first fully functional Domain Suite (Real Estate as the flagship)



| Task | Owner | Priority |

|---|---|---|

| Design and implement `subscribers` + `workflow_instances` tables in D1 | Backend | Critical |

| Build Subscriber Onboarding flow (generic + RE-specific) | Backend + Product | Critical |

| Build `WorkflowSubAgentDO` and state machine engine | Backend | Critical |

| Implement Internal A2A (JWT-based) for orchestrator → sub-agent delegation | Backend | Critical |

| Build `re.rent-collection` sub-agent (highest immediate business value) | Backend | Critical |

| Build `re.onboarding` sub-agent | Backend | High |

| Build `re.maintenance` sub-agent | Backend | High |

| Add `workflow_instance_id` to LangoPay A2A callbacks | Payments | Critical |

| Admin portal: Subscriber management dashboard | Frontend | High |

| Admin portal: Workflow monitoring screen | Frontend | Medium |



### Phase 2 — Domain Expansion (Weeks 9–16)



| Task | Owner | Priority |

|---|---|---|

| Hospitality Domain Suite (booking, checkout, concierge) | Backend | High |

| Education Domain Suite (fee payment, enrollment, results) | Backend | High |

| Finance/SACCO Domain Suite (savings, loan application, repayment) | Backend | High |

| B2C integration with LangoPay (enables payouts, refunds, disbursements) | Payments | Critical for Phase 2 |

| Scheduled workflow engine (Cron Triggers + reminder jobs) | Backend | High |

| Subscriber billing — Paystack integration for T3 subscription fees (card) + Daraja STK Push (M-Pesa recurring) | Payments | Medium |

| Subscriber KYC tier enforcement in workflow engine | Compliance | Critical |



### Phase 3 — Full Platform + Premium Domains (Weeks 17–24)



| Task | Owner | Priority |

|---|---|---|

| Agriculture Domain Suite (USSD-first design) | Backend | High |

| HR & Staffing Suite (payroll, advances, compliance) | Backend | High |

| Logistics Domain Suite (COD, dispatch, driver payout) | Backend | Medium |

| Legal Domain Suite (intake, billing, documents) | Backend | Medium |

| Retail Domain Suite (catalogue, cart, fulfillment) | Backend | Medium |

| Cross-domain workflows (HR agent triggers LangoPay bulk payroll + notifies staff via their own subscriber subscriptions) | Platform | Strategic |

| Marketplace: allow 3rd-party sub-agent publishing | Platform | Strategic |



---



## 15. Architecture Decision Records (ADRs)



### ADR-01: Orchestrator + Sub-Agent Pattern (vs Monolithic Domain Agent)



**Decision:** Decompose each domain agent into an Orchestrator Agent + specialized Sub-Agents.



**Alternatives Considered:**

1. *Monolithic agent with all-in-one logic* — rejected: becomes unmanageable at 50+ workflows per domain; no workflow durability

2. *Microservice per workflow with REST calls* — rejected: loses A2A composability; harder to reuse across channels

3. *Keep single agent, add state machine inside it* — rejected: cannot handle long-running multi-day workflows; hit Durable Object memory limits with complex state



**Rationale:** A2A protocol natively supports hierarchical delegation. Having sub-agents as independent A2A-addressable units means they can be tested, updated, and deployed independently without touching the orchestrator. It also enables 3rd-party sub-agent publishing in the marketplace.



---



### ADR-02: Internal A2A (JWT) vs Full External A2A Everywhere



**Decision:** Use a simplified short-lived JWT (not full OAuth2 flow) for Orchestrator → Sub-Agent calls within the same platform trust boundary.



**Rationale:** Full OAuth2 client credentials for internal sub-agent calls would add 50–100ms per delegation (token endpoint roundtrip). Within the Cloudflare edge, where all workers run at the same PoP, a verified platform-issued JWT achieves the same security objectives at <1ms overhead.



**Security Safeguard:** Internal JWTs are signed with a platform-only secret, scoped to `internal-use-only`, validated on every sub-agent entry point, and carry `tenant_id` and `caller_agent` claims to prevent privilege escalation between domains.



---



### ADR-03: Workflow State in Durable Objects + D1 Dual Write



**Decision:** Active workflow step state lives in a Durable Object (for speed/in-memory operations); durable checkpoint state is written to D1 after every step completion.



**Rationale:** Durable Objects allow instant in-memory state access for within-session workflow steps. D1 provides crash durability. The dual-write ensures that if a Durable Object is evicted (after 10s of inactivity) and the user comes back 3 days later, the workflow resumes from D1. This gives us sub-millisecond step processing during active sessions AND multi-day workflow durability.



---



### ADR-04: MSISDN as Primary Subscriber Identity Anchor



**Decision:** The MSISDN (mobile number) is the authoritative identity anchor for subscribers, not platform-account credentials.



**Rationale:** 98% of interactions come from WhatsApp/USSD/Telegram where the MSISDN is automatically provided. Requiring subscribers to create a username/password creates significant drop-off in an East African context. By anchoring to MSISDN, subscribers have zero-friction access — their phone number IS their account. For high-value operations, MSISDN + KYC national ID provides sufficient identity assurance per CBK guidance.



---



### ADR-05: Domain Entities as JSONB (Not Domain-Specific Tables)



**Decision:** Domain-specific entities (properties, rooms, products, employees) are stored in a generic `domain_entities` table with a `JSONB entity_data` column rather than separate table per domain.



**Rationale:** 10 domains × 3–5 entity types each = 30–50 tables. At early stage, schema churn is high as we learn each domain. JSONB allows schema evolution without migrations. D1 (SQLite) supports JSONB indexing for performance on the common query paths (filter by `tenant_id`, `entity_type`, `status`).



**Caveat:** If any entity type exceeds 10,000 rows per tenant, we evaluate dedicated tables at that point.



---



## 16. Open Questions



| # | Question | Owner | Priority |

|---|---|---|---|

| OQ-01 | Should subscriber subscriptions be managed by Kynes billing (Paystack card subscriptions + Daraja M-Pesa STK Push) or exclusively by the SME via M-Pesa recurring? | Product + Payments | High |

| OQ-02 | What is the compliance requirement for collecting and storing national IDs of T3 subscribers at scale? Does CBK require us to hold an agent/PSP license for this data? | Compliance | Critical |

| OQ-03 | Should sub-agents be individually configurable (enable/disable) by the SME admin, or bundled as an all-or-nothing domain suite? | Product | High |

| OQ-04 | How do we handle multi-language (Swahili, Kikuyu, Luo, Kalenjin) for subscriber-facing sub-agents, especially in USSD? | NLP | Medium |

| OQ-05 | When a subscriber interacts from both WhatsApp AND USSD (same MSISDN), do we merge into one session or treat as separate channels? | Platform | Medium |

| OQ-06 | For the finance/SACCO domain — does offering a loan application workflow require a separate SASRA (SACCO regulator) digital service approval beyond the SME's own SASRA license? | Compliance + Legal | Critical |

| OQ-07 | Can external 3rd-party developers publish sub-agents to the marketplace? If so, what vetting process and revenue share model applies? | Marketplace | Strategic |

| OQ-08 | Should subscribers have a web-based self-service portal in addition to chat channels? | Product | Medium |



---



*End of Document — Kynes Domain Sub-Agent Architecture v1.0*

