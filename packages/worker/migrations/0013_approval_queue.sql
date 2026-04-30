-- Approval queue for human-in-the-loop decisions
CREATE TABLE IF NOT EXISTS approval_queue (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'escalation',
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  guest_name TEXT NOT NULL DEFAULT 'Guest',
  guest_phone TEXT NOT NULL DEFAULT '',
  amount REAL,
  risk_level TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'pending',
  ai_recommendation TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at TEXT,
  decided_by TEXT,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

CREATE INDEX IF NOT EXISTS idx_approval_queue_tenant_status ON approval_queue(tenant_id, status);
