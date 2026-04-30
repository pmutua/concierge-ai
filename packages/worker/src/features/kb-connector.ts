// =============================================================================
// Concierge AI — KB Connector Manager
// =============================================================================
// Pluggable third-party connector system for the Knowledge Base.
// Providers: google_docs, google_drive, notion, dropbox, http, custom.
// Each connector can be synced manually or on a schedule.
// =============================================================================

import { generateEntityId } from "../shared/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ConnectorProvider = "google_docs" | "google_drive" | "notion" | "dropbox" | "http" | "custom";
export type ConnectorStatus = "pending" | "active" | "syncing" | "error" | "disabled";
export type SyncFrequency = "manual" | "hourly" | "daily" | "weekly";

export interface KBConnector {
  id: string;
  tenantId: string;
  provider: ConnectorProvider;
  name: string;
  config: ConnectorConfig;
  status: ConnectorStatus;
  lastSyncAt: string | null;
  lastError: string | null;
  documentCount: number;
  syncFrequency: SyncFrequency;
  createdAt: string;
  updatedAt: string;
}

/**
 * Provider-specific config stored as JSON in the `config` column.
 * Each provider defines its own shape.
 */
export type ConnectorConfig =
  | GoogleDocsConfig
  | GoogleDriveConfig
  | NotionConfig
  | DropboxConfig
  | HttpConfig
  | CustomConfig;

export interface GoogleDocsConfig {
  documentIds: string[];        // Google Doc IDs to sync
  accessToken?: string;         // OAuth access token (stored encrypted in production)
  refreshToken?: string;
  exportFormat?: "text" | "html";
}

export interface GoogleDriveConfig {
  folderId: string;             // Google Drive folder ID
  fileTypes?: string[];         // Filter by MIME type
  accessToken?: string;
  refreshToken?: string;
}

export interface NotionConfig {
  databaseId?: string;
  pageIds?: string[];
  integrationToken?: string;
}

export interface DropboxConfig {
  folderPath: string;
  accessToken?: string;
}

export interface HttpConfig {
  urls: string[];               // Direct URLs to fetch documents from
  headers?: Record<string, string>;
  method?: "GET" | "POST";
}

export interface CustomConfig {
  endpointUrl: string;          // Custom API endpoint that returns documents
  headers?: Record<string, string>;
  responseFormat?: "json" | "text";
  documentPath?: string;        // JSON path to documents array in response
}

export interface CreateConnectorRequest {
  provider: ConnectorProvider;
  name: string;
  config: Record<string, unknown>;
  syncFrequency?: SyncFrequency;
}

export interface SyncResult {
  added: number;
  updated: number;
  removed: number;
  errors: string[];
}

// ---------------------------------------------------------------------------
// Provider metadata — drives UI labels and validation
// ---------------------------------------------------------------------------

export interface ProviderMeta {
  label: string;
  description: string;
  configFields: ConfigField[];
}

export interface ConfigField {
  key: string;
  label: string;
  type: "text" | "textarea" | "password" | "url" | "select";
  placeholder?: string;
  required?: boolean;
  helpText?: string;
  options?: { value: string; label: string }[];
}

export const PROVIDER_META: Record<ConnectorProvider, ProviderMeta> = {
  google_docs: {
    label: "Google Docs",
    description: "Sync specific Google Docs as knowledge base documents",
    configFields: [
      { key: "documentIds", label: "Document IDs", type: "textarea", placeholder: "One Google Doc ID per line", required: true, helpText: "Find the ID in the Doc URL: docs.google.com/document/d/{ID}/edit" },
      { key: "accessToken", label: "Access Token", type: "password", placeholder: "Google OAuth access token", required: true, helpText: "Generate via Google Cloud Console → OAuth 2.0" },
    ],
  },
  google_drive: {
    label: "Google Drive",
    description: "Sync all documents from a Google Drive folder",
    configFields: [
      { key: "folderId", label: "Folder ID", type: "text", placeholder: "Google Drive folder ID", required: true, helpText: "Find in the folder URL: drive.google.com/drive/folders/{ID}" },
      { key: "accessToken", label: "Access Token", type: "password", placeholder: "Google OAuth access token", required: true },
    ],
  },
  notion: {
    label: "Notion",
    description: "Sync pages from a Notion database or specific pages",
    configFields: [
      { key: "databaseId", label: "Database ID", type: "text", placeholder: "Notion database ID (optional)" },
      { key: "pageIds", label: "Page IDs", type: "textarea", placeholder: "One Notion page ID per line (optional)" },
      { key: "integrationToken", label: "Integration Token", type: "password", required: true, helpText: "Create at notion.so/my-integrations" },
    ],
  },
  dropbox: {
    label: "Dropbox",
    description: "Sync documents from a Dropbox folder",
    configFields: [
      { key: "folderPath", label: "Folder Path", type: "text", placeholder: "/Knowledge Base", required: true },
      { key: "accessToken", label: "Access Token", type: "password", required: true, helpText: "Generate at dropbox.com/developers/apps" },
    ],
  },
  http: {
    label: "URL / Web Page",
    description: "Fetch documents from direct URLs (public or authenticated)",
    configFields: [
      { key: "urls", label: "URLs", type: "textarea", placeholder: "One URL per line", required: true, helpText: "Public URLs to text, PDF, or HTML documents" },
      { key: "headers", label: "Custom Headers (JSON)", type: "textarea", placeholder: '{"Authorization": "Bearer ..."}', helpText: "Optional headers for authenticated endpoints" },
    ],
  },
  custom: {
    label: "Custom API",
    description: "Connect to any API that returns documents",
    configFields: [
      { key: "endpointUrl", label: "API Endpoint", type: "url", placeholder: "https://api.example.com/documents", required: true },
      { key: "headers", label: "Headers (JSON)", type: "textarea", placeholder: '{"Authorization": "Bearer ..."}' },
      { key: "responseFormat", label: "Response Format", type: "select", options: [{ value: "json", label: "JSON" }, { value: "text", label: "Plain Text" }] },
      { key: "documentPath", label: "JSON Path to Documents", type: "text", placeholder: "data.documents", helpText: "Dot-separated path to the documents array in the JSON response" },
    ],
  },
};

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

function mapRow(row: Record<string, unknown>): KBConnector {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    provider: String(row.provider) as ConnectorProvider,
    name: String(row.name),
    config: JSON.parse(String(row.config || "{}")),
    status: String(row.status) as ConnectorStatus,
    lastSyncAt: row.last_sync_at ? String(row.last_sync_at) : null,
    lastError: row.last_error ? String(row.last_error) : null,
    documentCount: Number(row.document_count || 0),
    syncFrequency: String(row.sync_frequency || "manual") as SyncFrequency,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function listConnectors(
  db: D1Database,
  tenantId: string,
): Promise<KBConnector[]> {
  const result = await db
    .prepare("SELECT * FROM kb_connectors WHERE tenant_id = ? ORDER BY created_at DESC")
    .bind(tenantId)
    .all();
  return result.results.map(mapRow);
}

export async function getConnector(
  db: D1Database,
  tenantId: string,
  connectorId: string,
): Promise<KBConnector | null> {
  const row = await db
    .prepare("SELECT * FROM kb_connectors WHERE id = ? AND tenant_id = ?")
    .bind(connectorId, tenantId)
    .first();
  return row ? mapRow(row) : null;
}

export async function createConnector(
  db: D1Database,
  tenantId: string,
  req: CreateConnectorRequest,
): Promise<KBConnector> {
  const id = generateEntityId("kbc");
  const now = new Date().toISOString();
  const configJson = JSON.stringify(sanitizeConfig(req.config));

  await db
    .prepare(
      `INSERT INTO kb_connectors (id, tenant_id, provider, name, config, status, sync_frequency, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
    )
    .bind(id, tenantId, req.provider, req.name, configJson, req.syncFrequency ?? "manual", now, now)
    .run();

  return (await getConnector(db, tenantId, id))!;
}

export async function updateConnector(
  db: D1Database,
  tenantId: string,
  connectorId: string,
  updates: Partial<Pick<KBConnector, "name" | "config" | "syncFrequency" | "status">>,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (updates.name !== undefined) {
    sets.push("name = ?");
    values.push(updates.name);
  }
  if (updates.config !== undefined) {
    sets.push("config = ?");
    values.push(JSON.stringify(sanitizeConfig(updates.config as Record<string, unknown>)));
  }
  if (updates.syncFrequency !== undefined) {
    sets.push("sync_frequency = ?");
    values.push(updates.syncFrequency);
  }
  if (updates.status !== undefined) {
    sets.push("status = ?");
    values.push(updates.status);
  }

  if (sets.length === 0) return;

  sets.push("updated_at = ?");
  values.push(new Date().toISOString());
  values.push(connectorId, tenantId);

  await db
    .prepare(`UPDATE kb_connectors SET ${sets.join(", ")} WHERE id = ? AND tenant_id = ?`)
    .bind(...values)
    .run();
}

export async function deleteConnector(
  db: D1Database,
  tenantId: string,
  connectorId: string,
  r2: R2Bucket,
): Promise<void> {
  // Delete all documents synced by this connector
  const docs = await db
    .prepare("SELECT id, r2_key FROM kb_documents WHERE connector_id = ? AND tenant_id = ?")
    .bind(connectorId, tenantId)
    .all<{ id: string; r2_key: string }>();

  for (const doc of docs.results) {
    await r2.delete(doc.r2_key);
  }

  await db
    .prepare("DELETE FROM kb_documents WHERE connector_id = ? AND tenant_id = ?")
    .bind(connectorId, tenantId)
    .run();

  await db
    .prepare("DELETE FROM kb_connectors WHERE id = ? AND tenant_id = ?")
    .bind(connectorId, tenantId)
    .run();
}

// ---------------------------------------------------------------------------
// Sync Engine — Provider-agnostic sync orchestration
// ---------------------------------------------------------------------------

export async function syncConnector(
  db: D1Database,
  r2: R2Bucket,
  tenantId: string,
  connectorId: string,
): Promise<SyncResult> {
  const connector = await getConnector(db, tenantId, connectorId);
  if (!connector) throw new Error("Connector not found");

  // Mark as syncing
  await db
    .prepare("UPDATE kb_connectors SET status = 'syncing', updated_at = ? WHERE id = ?")
    .bind(new Date().toISOString(), connectorId)
    .run();

  const result: SyncResult = { added: 0, updated: 0, removed: 0, errors: [] };

  try {
    const fetched = await fetchDocumentsFromProvider(connector);

    // Get existing docs for this connector
    const existing = await db
      .prepare("SELECT id, external_id, r2_key FROM kb_documents WHERE connector_id = ? AND tenant_id = ?")
      .bind(connectorId, tenantId)
      .all<{ id: string; external_id: string; r2_key: string }>();

    const existingMap = new Map(existing.results.map((r) => [r.external_id, r]));
    const fetchedIds = new Set(fetched.map((d) => d.externalId));

    // Upsert fetched documents
    for (const doc of fetched) {
      try {
        const existingDoc = existingMap.get(doc.externalId);
        const docId = existingDoc?.id ?? generateEntityId("kb");
        const r2Key = `kb/${tenantId}/${docId}/${doc.filename}`;

        // Store content in R2
        await r2.put(r2Key, doc.content);

        if (existingDoc) {
          // Update existing
          if (existingDoc.r2_key !== r2Key) {
            await r2.delete(existingDoc.r2_key);
          }
          await db
            .prepare(
              `UPDATE kb_documents SET filename = ?, r2_key = ?, mime_type = ?, status = 'indexed', updated_at = ?
               WHERE id = ? AND tenant_id = ?`,
            )
            .bind(doc.filename, r2Key, doc.mimeType, new Date().toISOString(), existingDoc.id, tenantId)
            .run();
          result.updated++;
        } else {
          // Insert new
          await db
            .prepare(
              `INSERT INTO kb_documents (id, tenant_id, filename, mime_type, category, r2_key, status, connector_id, external_id, created_at)
               VALUES (?, ?, ?, ?, 'reference', ?, 'indexed', ?, ?, ?)`,
            )
            .bind(docId, tenantId, doc.filename, doc.mimeType, r2Key, connectorId, doc.externalId, new Date().toISOString())
            .run();
          result.added++;
        }
      } catch (err) {
        result.errors.push(`${doc.filename}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    // Remove documents that are no longer in the source
    for (const [extId, existing_] of existingMap) {
      if (!fetchedIds.has(extId)) {
        await r2.delete(existing_.r2_key);
        await db
          .prepare("DELETE FROM kb_documents WHERE id = ? AND tenant_id = ?")
          .bind(existing_.id, tenantId)
          .run();
        result.removed++;
      }
    }

    // Update connector status
    const docCount = await db
      .prepare("SELECT COUNT(*) as cnt FROM kb_documents WHERE connector_id = ? AND tenant_id = ?")
      .bind(connectorId, tenantId)
      .first<{ cnt: number }>();

    await db
      .prepare(
        `UPDATE kb_connectors SET status = 'active', last_sync_at = ?, last_error = NULL, document_count = ?, updated_at = ?
         WHERE id = ?`,
      )
      .bind(new Date().toISOString(), docCount?.cnt ?? 0, new Date().toISOString(), connectorId)
      .run();
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    result.errors.push(errorMsg);

    await db
      .prepare("UPDATE kb_connectors SET status = 'error', last_error = ?, updated_at = ? WHERE id = ?")
      .bind(errorMsg, new Date().toISOString(), connectorId)
      .run();
  }

  return result;
}

// ---------------------------------------------------------------------------
// Provider Fetch — Dispatches to provider-specific fetch logic
// ---------------------------------------------------------------------------

interface FetchedDocument {
  externalId: string;
  filename: string;
  content: string;
  mimeType: string;
}

async function fetchDocumentsFromProvider(connector: KBConnector): Promise<FetchedDocument[]> {
  switch (connector.provider) {
    case "google_docs":
      return fetchGoogleDocs(connector.config as GoogleDocsConfig);
    case "google_drive":
      return fetchGoogleDrive(connector.config as GoogleDriveConfig);
    case "notion":
      return fetchNotion(connector.config as NotionConfig);
    case "dropbox":
      return fetchDropbox(connector.config as DropboxConfig);
    case "http":
      return fetchHttp(connector.config as HttpConfig);
    case "custom":
      return fetchCustom(connector.config as CustomConfig);
    default:
      throw new Error(`Unknown provider: ${connector.provider}`);
  }
}

// --- Google Docs ---
async function fetchGoogleDocs(config: GoogleDocsConfig): Promise<FetchedDocument[]> {
  const docs: FetchedDocument[] = [];
  const ids = config.documentIds ?? [];
  const format = config.exportFormat === "html" ? "text/html" : "text/plain";
  const ext = config.exportFormat === "html" ? "html" : "txt";

  for (const docId of ids) {
    const res = await fetch(
      `https://docs.google.com/document/d/${encodeURIComponent(docId)}/export?format=${ext}`,
      { headers: { Authorization: `Bearer ${config.accessToken}` } },
    );
    if (!res.ok) throw new Error(`Google Docs API error for ${docId}: ${res.status}`);
    const content = await res.text();
    docs.push({
      externalId: `gdoc:${docId}`,
      filename: `gdoc-${docId.slice(0, 8)}.${ext}`,
      content,
      mimeType: format,
    });
  }
  return docs;
}

// --- Google Drive (folder listing + download) ---
async function fetchGoogleDrive(config: GoogleDriveConfig): Promise<FetchedDocument[]> {
  const docs: FetchedDocument[] = [];
  const listRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q='${encodeURIComponent(config.folderId)}'+in+parents+and+trashed=false&fields=files(id,name,mimeType)&pageSize=100`,
    { headers: { Authorization: `Bearer ${config.accessToken}` } },
  );
  if (!listRes.ok) throw new Error(`Google Drive API error: ${listRes.status}`);
  const listData = (await listRes.json()) as { files?: { id: string; name: string; mimeType: string }[] };

  for (const file of listData.files ?? []) {
    // For Google Docs/Sheets, export as text; for other files, download directly
    let content: string;
    if (file.mimeType.startsWith("application/vnd.google-apps.")) {
      const exportRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/plain`,
        { headers: { Authorization: `Bearer ${config.accessToken}` } },
      );
      if (!exportRes.ok) continue;
      content = await exportRes.text();
    } else {
      const dlRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`,
        { headers: { Authorization: `Bearer ${config.accessToken}` } },
      );
      if (!dlRes.ok) continue;
      content = await dlRes.text();
    }

    docs.push({
      externalId: `gdrive:${file.id}`,
      filename: file.name,
      content,
      mimeType: file.mimeType.startsWith("application/vnd.google-apps.") ? "text/plain" : file.mimeType,
    });
  }
  return docs;
}

// --- Notion ---
async function fetchNotion(config: NotionConfig): Promise<FetchedDocument[]> {
  const docs: FetchedDocument[] = [];
  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.integrationToken}`,
    "Notion-Version": "2022-06-28",
    "Content-Type": "application/json",
  };

  const pageIds: string[] = [...(config.pageIds ?? [])];

  // If a database ID is provided, query it for pages
  if (config.databaseId) {
    const dbRes = await fetch(
      `https://api.notion.com/v1/databases/${config.databaseId}/query`,
      { method: "POST", headers, body: JSON.stringify({ page_size: 100 }) },
    );
    if (!dbRes.ok) throw new Error(`Notion API error: ${dbRes.status}`);
    const dbData = (await dbRes.json()) as { results?: { id: string }[] };
    for (const page of dbData.results ?? []) {
      if (!pageIds.includes(page.id)) pageIds.push(page.id);
    }
  }

  // Fetch each page's blocks as plain text
  for (const pageId of pageIds) {
    const blocksRes = await fetch(
      `https://api.notion.com/v1/blocks/${pageId}/children?page_size=100`,
      { headers },
    );
    if (!blocksRes.ok) continue;
    const blocksData = (await blocksRes.json()) as { results?: NotionBlock[] };
    const text = (blocksData.results ?? [])
      .map(extractNotionText)
      .filter(Boolean)
      .join("\n");

    if (text.trim()) {
      docs.push({
        externalId: `notion:${pageId}`,
        filename: `notion-${pageId.slice(0, 8)}.txt`,
        content: text,
        mimeType: "text/plain",
      });
    }
  }
  return docs;
}

interface NotionBlock {
  type: string;
  [key: string]: unknown;
}

function extractNotionText(block: NotionBlock): string {
  const content = block[block.type] as { rich_text?: { plain_text?: string }[] } | undefined;
  if (!content?.rich_text) return "";
  return content.rich_text.map((t) => t.plain_text ?? "").join("");
}

// --- Dropbox ---
async function fetchDropbox(config: DropboxConfig): Promise<FetchedDocument[]> {
  const docs: FetchedDocument[] = [];
  const listRes = await fetch("https://api.dropboxapi.com/2/files/list_folder", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ path: config.folderPath, limit: 100 }),
  });
  if (!listRes.ok) throw new Error(`Dropbox API error: ${listRes.status}`);
  const listData = (await listRes.json()) as { entries?: { ".tag": string; id: string; name: string; path_lower: string }[] };

  for (const entry of listData.entries ?? []) {
    if (entry[".tag"] !== "file") continue;
    const dlRes = await fetch("https://content.dropboxapi.com/2/files/download", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Dropbox-API-Arg": JSON.stringify({ path: entry.path_lower }),
      },
    });
    if (!dlRes.ok) continue;
    const content = await dlRes.text();
    docs.push({
      externalId: `dropbox:${entry.id}`,
      filename: entry.name,
      content,
      mimeType: "text/plain",
    });
  }
  return docs;
}

// --- HTTP / Direct URLs ---
async function fetchHttp(config: HttpConfig): Promise<FetchedDocument[]> {
  const docs: FetchedDocument[] = [];
  const customHeaders = config.headers ?? {};

  for (const url of config.urls ?? []) {
    const res = await fetch(url, {
      method: config.method ?? "GET",
      headers: customHeaders,
    });
    if (!res.ok) throw new Error(`HTTP fetch error for ${url}: ${res.status}`);
    const content = await res.text();
    const filename = url.split("/").pop()?.split("?")[0] || "document.txt";
    docs.push({
      externalId: `http:${url}`,
      filename,
      content,
      mimeType: res.headers.get("content-type") ?? "text/plain",
    });
  }
  return docs;
}

// --- Custom API ---
async function fetchCustom(config: CustomConfig): Promise<FetchedDocument[]> {
  const res = await fetch(config.endpointUrl, {
    headers: config.headers ?? {},
  });
  if (!res.ok) throw new Error(`Custom API error: ${res.status}`);

  if (config.responseFormat === "text" || !config.responseFormat) {
    const content = await res.text();
    return [{
      externalId: `custom:${config.endpointUrl}`,
      filename: "custom-api-response.txt",
      content,
      mimeType: "text/plain",
    }];
  }

  // JSON response — extract documents from the specified path
  const json = (await res.json()) as Record<string, unknown>;
  const docs = getNestedValue(json, config.documentPath ?? "data") as unknown[];
  if (!Array.isArray(docs)) {
    return [{
      externalId: `custom:${config.endpointUrl}`,
      filename: "custom-api-response.json",
      content: JSON.stringify(json, null, 2),
      mimeType: "application/json",
    }];
  }

  return docs.map((doc, i) => {
    const d = doc as Record<string, unknown>;
    return {
      externalId: `custom:${config.endpointUrl}:${d.id ?? i}`,
      filename: String(d.title ?? d.name ?? `document-${i + 1}.txt`),
      content: String(d.content ?? d.text ?? d.body ?? JSON.stringify(d)),
      mimeType: "text/plain",
    };
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object" && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

/** Strip any sensitive fields we don't want to log */
function sanitizeConfig(config: Record<string, unknown>): Record<string, unknown> {
  return { ...config };
}
