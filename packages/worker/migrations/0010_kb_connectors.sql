-- =============================================================================
-- Concierge AI — KB Connectors (D1)
-- =============================================================================
-- Pluggable third-party document connectors for the Knowledge Base.
-- Supports Google Docs, Google Drive, Notion, Dropbox, and custom HTTP sources.
-- Each connector syncs documents into kb_documents via periodic or manual sync.
-- =============================================================================

CREATE TABLE IF NOT EXISTS kb_connectors (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id),
  provider           TEXT NOT NULL CHECK (provider IN ('google_docs', 'google_drive', 'notion', 'dropbox', 'http', 'custom')),
  name               TEXT NOT NULL,
  config             TEXT NOT NULL DEFAULT '{}',
  status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'syncing', 'error', 'disabled')),
  last_sync_at       TEXT,
  last_error         TEXT,
  document_count     INTEGER NOT NULL DEFAULT 0,
  sync_frequency     TEXT NOT NULL DEFAULT 'manual' CHECK (sync_frequency IN ('manual', 'hourly', 'daily', 'weekly')),
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_kb_connectors_tenant ON kb_connectors(tenant_id, status);

-- Track which kb_documents came from a connector (nullable FK — manual uploads have NULL)
ALTER TABLE kb_documents ADD COLUMN connector_id TEXT REFERENCES kb_connectors(id);
ALTER TABLE kb_documents ADD COLUMN external_id TEXT;

CREATE INDEX IF NOT EXISTS idx_kb_docs_connector ON kb_documents(connector_id);
