-- Migration 0014: Reconciliation columns + workflow-payment linkage
-- Enables autonomous payment reconciliation and bridges workflow↔payment gap

-- Track reconciliation state on payment_transactions
ALTER TABLE payment_transactions ADD COLUMN reconciled_at TEXT;
ALTER TABLE payment_transactions ADD COLUMN reconciled_booking_id TEXT;
ALTER TABLE payment_transactions ADD COLUMN reconciliation_status TEXT DEFAULT 'pending';

-- Link workflows to payment intents for resume-on-callback
ALTER TABLE active_workflows ADD COLUMN payment_intent_id TEXT;
ALTER TABLE active_workflows ADD COLUMN current_step TEXT;
ALTER TABLE active_workflows ADD COLUMN steps_json TEXT DEFAULT '[]';

-- Link approval_queue entries to workflows/payments for downstream actions
ALTER TABLE approval_queue ADD COLUMN workflow_id TEXT;
ALTER TABLE approval_queue ADD COLUMN payment_intent_id TEXT;

-- Reconciliation disputes table
CREATE TABLE IF NOT EXISTS reconciliation_disputes (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  transaction_id TEXT NOT NULL,
  dispute_type TEXT NOT NULL, -- 'unmatched_payment', 'amount_mismatch', 'duplicate', 'timeout'
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'KES',
  expected_booking_id TEXT,
  status TEXT NOT NULL DEFAULT 'open', -- 'open', 'resolved', 'escalated'
  resolution TEXT,
  resolved_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

CREATE INDEX idx_recon_disputes_tenant ON reconciliation_disputes(tenant_id, status);
CREATE INDEX idx_recon_disputes_created ON reconciliation_disputes(created_at);
CREATE INDEX idx_payment_tx_recon ON payment_transactions(reconciliation_status, tenant_id);
