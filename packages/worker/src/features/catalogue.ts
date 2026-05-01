// =============================================================================
// Concierge AI — Channel Catalogue Sync
// =============================================================================
// Product catalogue management with channel-specific formatting for
// WhatsApp (list messages) and Telegram (inline keyboard + photos).
//
// Features:
//   - CRUD catalogue items per tenant (D1 + optional R2 images)
//   - Search / browse by category
//   - Format for WhatsApp list messages and Telegram inline keyboards
//   - Stock tracking with out-of-stock auto-replies
//   - "What do you sell?" / "Mnauza nini?" → catalogue response
// =============================================================================

import type { Env } from "../shared/types";
import { generateEntityId } from "../shared/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CatalogueItem {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  category: string | null;
  imageR2Key: string | null;
  stockQuantity: number | null;
  sku: string | null;
  status: "active" | "out_of_stock" | "discontinued";
  restockDate: string | null;
}

export interface CreateItemRequest {
  tenantId: string;
  name: string;
  description?: string;
  price: number;
  currency?: string;
  category?: string;
  stockQuantity?: number;
  sku?: string;
}

export interface UpdateItemRequest {
  tenantId: string;
  itemId: string;
  name?: string;
  description?: string;
  price?: number;
  category?: string;
  stockQuantity?: number;
  status?: "active" | "out_of_stock" | "discontinued";
  restockDate?: string;
}

export interface CatalogueQuery {
  tenantId: string;
  category?: string;
  search?: string;
  status?: string;
  limit?: number;
  offset?: number;
}

// ---------------------------------------------------------------------------
// CRUD Operations
// ---------------------------------------------------------------------------

export async function createCatalogueItem(
  req: CreateItemRequest,
  env: Env,
): Promise<CatalogueItem> {
  const id = generateEntityId("cat");
  const currency = req.currency ?? "KES";

  await env.PLATFORM_DB.prepare(
    `INSERT INTO catalogue_items (id, tenant_id, name, description, price, currency, category, stock_quantity, sku)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      req.tenantId,
      req.name,
      req.description ?? null,
      req.price,
      currency,
      req.category ?? null,
      req.stockQuantity ?? null,
      req.sku ?? null,
    )
    .run();

  return {
    id,
    tenantId: req.tenantId,
    name: req.name,
    description: req.description ?? null,
    price: req.price,
    currency,
    category: req.category ?? null,
    imageR2Key: null,
    stockQuantity: req.stockQuantity ?? null,
    sku: req.sku ?? null,
    status: "active",
    restockDate: null,
  };
}

export async function updateCatalogueItem(
  req: UpdateItemRequest,
  env: Env,
): Promise<boolean> {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (req.name !== undefined) { fields.push("name = ?"); values.push(req.name); }
  if (req.description !== undefined) { fields.push("description = ?"); values.push(req.description); }
  if (req.price !== undefined) { fields.push("price = ?"); values.push(req.price); }
  if (req.category !== undefined) { fields.push("category = ?"); values.push(req.category); }
  if (req.stockQuantity !== undefined) {
    fields.push("stock_quantity = ?");
    values.push(req.stockQuantity);
    // Auto-set status based on stock
    if (req.stockQuantity === 0 && req.status === undefined) {
      fields.push("status = ?");
      values.push("out_of_stock");
    }
  }
  if (req.status !== undefined) { fields.push("status = ?"); values.push(req.status); }
  if (req.restockDate !== undefined) { fields.push("restock_date = ?"); values.push(req.restockDate); }

  if (fields.length === 0) return false;

  fields.push("updated_at = datetime('now')");
  values.push(req.itemId, req.tenantId);

  await env.PLATFORM_DB.prepare(
    `UPDATE catalogue_items SET ${fields.join(", ")} WHERE id = ? AND tenant_id = ?`,
  )
    .bind(...values)
    .run();

  return true;
}

export async function deleteCatalogueItem(
  tenantId: string,
  itemId: string,
  env: Env,
): Promise<boolean> {
  const result = await env.PLATFORM_DB.prepare(
    "DELETE FROM catalogue_items WHERE id = ? AND tenant_id = ?",
  )
    .bind(itemId, tenantId)
    .run();

  return (result.meta?.changes ?? 0) > 0;
}

export async function queryCatalogue(
  query: CatalogueQuery,
  env: Env,
): Promise<{ items: CatalogueItem[]; total: number }> {
  const conditions: string[] = ["tenant_id = ?"];
  const values: unknown[] = [query.tenantId];

  if (query.category) {
    conditions.push("category = ?");
    values.push(query.category);
  }
  if (query.status) {
    conditions.push("status = ?");
    values.push(query.status);
  }
  if (query.search) {
    conditions.push("(name LIKE ? OR description LIKE ?)");
    values.push(`%${query.search}%`, `%${query.search}%`);
  }

  const where = conditions.join(" AND ");
  const limit = Math.min(query.limit ?? 20, 50);
  const offset = query.offset ?? 0;

  const [countResult, itemsResult] = await Promise.all([
    env.PLATFORM_DB.prepare(`SELECT COUNT(*) as total FROM catalogue_items WHERE ${where}`)
      .bind(...values)
      .first<{ total: number }>(),
    env.PLATFORM_DB.prepare(
      `SELECT * FROM catalogue_items WHERE ${where} ORDER BY category, name LIMIT ? OFFSET ?`,
    )
      .bind(...values, limit, offset)
      .all(),
  ]);

  return {
    items: (itemsResult.results ?? []).map(mapRowToItem),
    total: countResult?.total ?? 0,
  };
}

export async function getCatalogueItem(
  tenantId: string,
  itemId: string,
  env: Env,
): Promise<CatalogueItem | null> {
  const row = await env.PLATFORM_DB.prepare(
    "SELECT * FROM catalogue_items WHERE id = ? AND tenant_id = ?",
  )
    .bind(itemId, tenantId)
    .first();

  return row ? mapRowToItem(row) : null;
}

/**
 * Get distinct categories for a tenant's catalogue.
 */
export async function getCatalogueCategories(
  tenantId: string,
  env: Env,
): Promise<string[]> {
  const rows = await env.PLATFORM_DB.prepare(
    "SELECT DISTINCT category FROM catalogue_items WHERE tenant_id = ? AND category IS NOT NULL AND status = 'active' ORDER BY category",
  )
    .bind(tenantId)
    .all<{ category: string }>();

  return (rows.results ?? []).map((r) => r.category);
}

// ---------------------------------------------------------------------------
// Upload Catalogue Image
// ---------------------------------------------------------------------------

export async function uploadCatalogueImage(
  tenantId: string,
  itemId: string,
  imageData: ArrayBuffer,
  contentType: string,
  env: Env,
): Promise<string> {
  const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
  const r2Key = `tenants/${tenantId}/catalogue/${itemId}.${ext}`;

  await env.PLATFORM_R2.put(r2Key, imageData, {
    httpMetadata: { contentType },
    customMetadata: { tenantId, itemId },
  });

  await env.PLATFORM_DB.prepare(
    "UPDATE catalogue_items SET image_r2_key = ?, updated_at = datetime('now') WHERE id = ? AND tenant_id = ?",
  )
    .bind(r2Key, itemId, tenantId)
    .run();

  return r2Key;
}

// ---------------------------------------------------------------------------
// Channel Formatting
// ---------------------------------------------------------------------------

/**
 * Format catalogue items for a specific channel.
 */
export function formatCatalogueForChannel(
  items: CatalogueItem[],
  channel: "whatsapp" | "telegram" | "web",
  tenantName: string,
): ChannelCatalogueMessage {
  if (items.length === 0) {
    return {
      channel,
      text: channel === "telegram"
        ? "📦 No products available at the moment. Check back later!"
        : "📦 No products available at the moment. Check back later!",
    };
  }

  if (channel === "telegram") {
    return formatTelegramCatalogue(items, tenantName);
  }

  if (channel === "whatsapp") {
    return formatWhatsAppCatalogue(items, tenantName);
  }

  return formatWebCatalogue(items);
}

interface ChannelCatalogueMessage {
  channel: string;
  text: string;
  replyMarkup?: unknown;
  items?: Array<{ text: string; replyMarkup?: unknown; photoUrl?: string }>;
}

function formatTelegramCatalogue(items: CatalogueItem[], tenantName: string): ChannelCatalogueMessage {
  // Group by category
  const categories = new Map<string, CatalogueItem[]>();
  for (const item of items) {
    const cat = item.category ?? "Other";
    const existing = categories.get(cat) ?? [];
    existing.push(item);
    categories.set(cat, existing);
  }

  // Build per-item photo cards for items with images
  const photoCards: Array<{ text: string; replyMarkup?: unknown; photoUrl?: string }> = [];
  const textLines = [`🏪 <b>${tenantName} — Products</b>`, ""];

  for (const [category, catItems] of categories) {
    textLines.push(`<b>${category}</b>`);
    for (const item of catItems.slice(0, 8)) {
      const price = `KES ${item.price.toLocaleString("en-KE")}`;
      const stockTag = item.status === "out_of_stock" ? " ❌ Out of stock" : "";
      textLines.push(`  • ${item.name} — ${price}${stockTag}`);

      if (item.imageR2Key && item.status === "active") {
        const caption = `<b>${item.name}</b>\n${price}${item.description ? `\n${item.description}` : ""}`;
        photoCards.push({
          text: caption,
          photoUrl: item.imageR2Key,
          replyMarkup: { inline_keyboard: [
            [{ text: `💰 Book ${item.name}`, callback_data: `cat_buy_${item.id}` }],
          ]},
        });
      }
    }
    textLines.push("");
  }

  // If we have photo cards, return them as separate items
  if (photoCards.length > 0) {
    return {
      channel: "telegram",
      text: textLines.join("\n"),
      items: photoCards,
    };
  }

  // Fallback: text-only with buttons
  const buttons: Array<Array<{ text: string; callback_data: string }>> = [];
  for (const [, catItems] of categories) {
    for (const item of catItems.slice(0, 8)) {
      if (item.status === "active") {
        buttons.push([
          { text: `💰 ${item.name}`, callback_data: `cat_buy_${item.id}` },
          { text: `ℹ️ Details`, callback_data: `cat_info_${item.id}` },
        ]);
      }
    }
  }

  return {
    channel: "telegram",
    text: textLines.join("\n"),
    replyMarkup: buttons.length > 0 ? { inline_keyboard: buttons.slice(0, 8) } : undefined,
  };
}

function formatWhatsAppCatalogue(items: CatalogueItem[], tenantName: string): ChannelCatalogueMessage {
  const lines = [`🏪 *${tenantName} — Products*`, ""];

  for (const item of items.slice(0, 10)) {
    const price = `KES ${item.price.toLocaleString("en-KE")}`;
    const stockTag = item.status === "out_of_stock" ? " ❌ Out of stock" : "";
    lines.push(`• *${item.name}* — ${price}${stockTag}`);
    if (item.description) lines.push(`  ${item.description.slice(0, 80)}`);
    lines.push("");
  }

  lines.push("Reply with a product name to learn more or place an order.");

  return {
    channel: "whatsapp",
    text: lines.join("\n"),
  };
}

function formatWebCatalogue(items: CatalogueItem[]): ChannelCatalogueMessage {
  return {
    channel: "web",
    text: JSON.stringify(items),
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mapRowToItem(row: Record<string, unknown>): CatalogueItem {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    name: row.name as string,
    description: (row.description as string) ?? null,
    price: row.price as number,
    currency: (row.currency as string) ?? "KES",
    category: (row.category as string) ?? null,
    imageR2Key: (row.image_r2_key as string) ?? null,
    stockQuantity: row.stock_quantity != null ? (row.stock_quantity as number) : null,
    sku: (row.sku as string) ?? null,
    status: (row.status as CatalogueItem["status"]) ?? "active",
    restockDate: (row.restock_date as string) ?? null,
  };
}
