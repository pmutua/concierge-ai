// =============================================================================
// Kynes MAP — Property Manager
// =============================================================================
// CRUD + search for real_estate domain property listings.
// Structured property queries, matching, and channel-specific formatting
// for WhatsApp (list messages) and Telegram (inline keyboards).
// =============================================================================

import type { Env } from "../shared/types";
import { generateEntityId } from "../shared/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type PropertyType = "apartment" | "house" | "studio" | "bedsitter" | "land" | "commercial" | "townhouse";
export type ListingType = "rent" | "sale";
export type PropertyAvailability = "available" | "reserved" | "rented" | "sold";

export interface Property {
  id: string;
  tenantId: string;
  title: string;
  description: string | null;
  propertyType: PropertyType;
  listingType: ListingType;
  bedrooms: number;
  bathrooms: number;
  price: number;
  currency: string;
  locationName: string;
  locationArea: string | null;
  amenities: string[];
  images: string[];
  agentPhone: string | null;
  featured: boolean;
  availability: PropertyAvailability;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePropertyRequest {
  tenantId: string;
  title: string;
  description?: string;
  propertyType?: PropertyType;
  listingType?: ListingType;
  bedrooms?: number;
  bathrooms?: number;
  price: number;
  currency?: string;
  locationName: string;
  locationArea?: string;
  amenities?: string[];
  agentPhone?: string;
  featured?: boolean;
}

export interface PropertySearchQuery {
  tenantId: string;
  propertyType?: PropertyType;
  listingType?: ListingType;
  minBedrooms?: number;
  maxBedrooms?: number;
  minPrice?: number;
  maxPrice?: number;
  locationArea?: string;
  availability?: PropertyAvailability;
  search?: string;
  limit?: number;
  offset?: number;
}

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

export async function createProperty(
  req: CreatePropertyRequest,
  env: Env,
): Promise<Property> {
  const id = generateEntityId("prop");

  await env.PLATFORM_DB.prepare(
    `INSERT INTO properties (id, tenant_id, title, description, property_type, listing_type, bedrooms, bathrooms, price, currency, location_name, location_area, amenities, agent_phone, featured)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      req.tenantId,
      req.title,
      req.description ?? null,
      req.propertyType ?? "apartment",
      req.listingType ?? "rent",
      req.bedrooms ?? 1,
      req.bathrooms ?? 1,
      req.price,
      req.currency ?? "KES",
      req.locationName,
      req.locationArea ?? null,
      JSON.stringify(req.amenities ?? []),
      req.agentPhone ?? null,
      req.featured ? 1 : 0,
    )
    .run();

  return (await getProperty(req.tenantId, id, env))!;
}

export async function getProperty(
  tenantId: string,
  propertyId: string,
  env: Env,
): Promise<Property | null> {
  const row = await env.PLATFORM_DB.prepare(
    `SELECT * FROM properties WHERE id = ? AND tenant_id = ? LIMIT 1`,
  )
    .bind(propertyId, tenantId)
    .first();

  return row ? mapRow(row) : null;
}

export async function updateProperty(
  tenantId: string,
  propertyId: string,
  updates: Partial<Omit<CreatePropertyRequest, "tenantId">> & { availability?: PropertyAvailability },
  env: Env,
): Promise<boolean> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (updates.title !== undefined) { sets.push("title = ?"); values.push(updates.title); }
  if (updates.description !== undefined) { sets.push("description = ?"); values.push(updates.description); }
  if (updates.propertyType !== undefined) { sets.push("property_type = ?"); values.push(updates.propertyType); }
  if (updates.listingType !== undefined) { sets.push("listing_type = ?"); values.push(updates.listingType); }
  if (updates.bedrooms !== undefined) { sets.push("bedrooms = ?"); values.push(updates.bedrooms); }
  if (updates.bathrooms !== undefined) { sets.push("bathrooms = ?"); values.push(updates.bathrooms); }
  if (updates.price !== undefined) { sets.push("price = ?"); values.push(updates.price); }
  if (updates.locationName !== undefined) { sets.push("location_name = ?"); values.push(updates.locationName); }
  if (updates.locationArea !== undefined) { sets.push("location_area = ?"); values.push(updates.locationArea); }
  if (updates.amenities !== undefined) { sets.push("amenities = ?"); values.push(JSON.stringify(updates.amenities)); }
  if (updates.agentPhone !== undefined) { sets.push("agent_phone = ?"); values.push(updates.agentPhone); }
  if (updates.featured !== undefined) { sets.push("featured = ?"); values.push(updates.featured ? 1 : 0); }
  if (updates.availability !== undefined) { sets.push("availability = ?"); values.push(updates.availability); }

  if (sets.length === 0) return false;

  sets.push("updated_at = datetime('now')");
  values.push(propertyId, tenantId);

  const result = await env.PLATFORM_DB.prepare(
    `UPDATE properties SET ${sets.join(", ")} WHERE id = ? AND tenant_id = ?`,
  )
    .bind(...values)
    .run();

  return (result.meta?.changes ?? 0) > 0;
}

export async function deleteProperty(
  tenantId: string,
  propertyId: string,
  env: Env,
): Promise<boolean> {
  const result = await env.PLATFORM_DB.prepare(
    `DELETE FROM properties WHERE id = ? AND tenant_id = ?`,
  )
    .bind(propertyId, tenantId)
    .run();

  return (result.meta?.changes ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Search & Match
// ---------------------------------------------------------------------------

export async function searchProperties(
  query: PropertySearchQuery,
  env: Env,
): Promise<{ items: Property[]; total: number }> {
  const where: string[] = ["tenant_id = ?"];
  const params: unknown[] = [query.tenantId];

  if (query.propertyType) {
    where.push("property_type = ?");
    params.push(query.propertyType);
  }
  if (query.listingType) {
    where.push("listing_type = ?");
    params.push(query.listingType);
  }
  if (query.minBedrooms !== undefined) {
    where.push("bedrooms >= ?");
    params.push(query.minBedrooms);
  }
  if (query.maxBedrooms !== undefined) {
    where.push("bedrooms <= ?");
    params.push(query.maxBedrooms);
  }
  if (query.minPrice !== undefined) {
    where.push("price >= ?");
    params.push(query.minPrice);
  }
  if (query.maxPrice !== undefined) {
    where.push("price <= ?");
    params.push(query.maxPrice);
  }
  if (query.locationArea) {
    where.push("LOWER(location_area) = ?");
    params.push(query.locationArea.toLowerCase());
  }
  if (query.availability) {
    where.push("availability = ?");
    params.push(query.availability);
  } else {
    where.push("availability IN ('available', 'reserved')");
  }
  if (query.search) {
    where.push("(LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(location_name) LIKE ?)");
    const term = `%${query.search.toLowerCase()}%`;
    params.push(term, term, term);
  }

  const whereClause = where.join(" AND ");
  const limit = Math.min(query.limit ?? 20, 50);
  const offset = query.offset ?? 0;

  const countResult = await env.PLATFORM_DB.prepare(
    `SELECT COUNT(*) as total FROM properties WHERE ${whereClause}`,
  )
    .bind(...params)
    .first<{ total: number }>();

  const rows = await env.PLATFORM_DB.prepare(
    `SELECT * FROM properties WHERE ${whereClause}
     ORDER BY featured DESC, created_at DESC
     LIMIT ? OFFSET ?`,
  )
    .bind(...params, limit, offset)
    .all();

  return {
    items: (rows.results ?? []).map(mapRow),
    total: countResult?.total ?? 0,
  };
}

/**
 * Match properties to user preferences extracted from conversation.
 * Returns ranked results for chatbot responses.
 */
export async function matchProperties(
  tenantId: string,
  preferences: {
    bedrooms?: number;
    maxPrice?: number;
    locationArea?: string;
    listingType?: ListingType;
  },
  env: Env,
): Promise<Property[]> {
  // Build flexible query — try exact match first, then relax
  const results = await searchProperties({
    tenantId,
    minBedrooms: preferences.bedrooms,
    maxBedrooms: preferences.bedrooms,
    maxPrice: preferences.maxPrice,
    locationArea: preferences.locationArea,
    listingType: preferences.listingType ?? "rent",
    availability: "available",
    limit: 5,
  }, env);

  if (results.items.length > 0) return results.items;

  // Relax: remove location filter
  if (preferences.locationArea) {
    const relaxed = await searchProperties({
      tenantId,
      minBedrooms: preferences.bedrooms,
      maxBedrooms: preferences.bedrooms,
      maxPrice: preferences.maxPrice,
      listingType: preferences.listingType ?? "rent",
      availability: "available",
      limit: 5,
    }, env);
    if (relaxed.items.length > 0) return relaxed.items;
  }

  // Relax further: remove bedroom filter
  const broad = await searchProperties({
    tenantId,
    maxPrice: preferences.maxPrice,
    listingType: preferences.listingType ?? "rent",
    availability: "available",
    limit: 5,
  }, env);

  return broad.items;
}

// ---------------------------------------------------------------------------
// Channel Formatting
// ---------------------------------------------------------------------------

export interface PropertyChannelMessage {
  channel: string;
  text: string;
  replyMarkup?: unknown;
}

export function formatPropertiesForChannel(
  properties: Property[],
  channel: "whatsapp" | "telegram" | "web",
  tenantName: string,
): PropertyChannelMessage {
  if (properties.length === 0) {
    return {
      channel,
      text: "🏠 No properties match your criteria right now. Try broadening your search or ask about a different area.",
    };
  }

  if (channel === "telegram") {
    return formatTelegramProperties(properties, tenantName);
  }

  if (channel === "whatsapp") {
    return formatWhatsAppProperties(properties, tenantName);
  }

  // Web — plain text
  const lines = [`🏠 ${tenantName} — ${properties.length} Properties Found`, ""];
  for (const p of properties) {
    const beds = p.bedrooms > 0 ? `${p.bedrooms}BR` : p.propertyType;
    const price = formatPrice(p.price, p.currency, p.listingType);
    lines.push(`• ${p.title} — ${beds} — ${price}`);
    lines.push(`  📍 ${p.locationName}`);
    if (p.amenities.length > 0) lines.push(`  ✅ ${p.amenities.slice(0, 4).join(", ")}`);
    lines.push("");
  }
  lines.push("Reply with a property name to get more details or book a viewing.");
  return { channel: "web", text: lines.join("\n") };
}

export function formatPropertyDetail(
  property: Property,
  channel: "whatsapp" | "telegram" | "web",
): PropertyChannelMessage {
  const beds = property.bedrooms > 0 ? `${property.bedrooms} Bedroom${property.bedrooms > 1 ? "s" : ""}` : property.propertyType;
  const baths = `${property.bathrooms} Bathroom${property.bathrooms > 1 ? "s" : ""}`;
  const price = formatPrice(property.price, property.currency, property.listingType);
  const status = property.availability === "available" ? "✅ Available" : `⚠️ ${property.availability}`;
  const amenitiesStr = property.amenities.length > 0 ? property.amenities.join(", ") : "Contact agent";

  const lines = [
    `🏠 *${property.title}*`,
    "",
    `📍 ${property.locationName}`,
    `🛏 ${beds} | 🚿 ${baths}`,
    `💰 ${price}`,
    `${status}`,
    "",
    `✅ Amenities: ${amenitiesStr}`,
  ];

  if (property.description) {
    lines.push("", property.description);
  }

  if (property.agentPhone) {
    lines.push("", `📞 Agent: ${property.agentPhone}`);
  }

  const text = lines.join("\n");

  if (channel === "telegram") {
    return {
      channel: "telegram",
      text: text.replace(/\*/g, "<b>").replace(/<b>/g, "<b>"),
      replyMarkup: {
        inline_keyboard: [
          [
            { text: "📅 Book Viewing", callback_data: `view_book_${property.id}` },
            { text: "💰 Pay Viewing Fee", callback_data: `view_pay_${property.id}` },
          ],
          [
            { text: "📞 Contact Agent", callback_data: `view_agent_${property.id}` },
          ],
        ],
      },
    };
  }

  return { channel, text };
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function formatTelegramProperties(properties: Property[], tenantName: string): PropertyChannelMessage {
  const lines = [`🏠 <b>${tenantName} — Properties</b>`, ""];
  const buttons: Array<Array<{ text: string; callback_data: string }>> = [];

  for (const p of properties.slice(0, 8)) {
    const beds = p.bedrooms > 0 ? `${p.bedrooms}BR` : p.propertyType;
    const price = formatPrice(p.price, p.currency, p.listingType);
    const star = p.featured ? "⭐ " : "";
    lines.push(`${star}<b>${p.title}</b>`);
    lines.push(`  📍 ${p.locationName} | ${beds} | ${price}`);
    lines.push("");

    buttons.push([
      { text: `🔍 ${p.title.slice(0, 25)}`, callback_data: `prop_detail_${p.id}` },
      { text: "📅 View", callback_data: `view_book_${p.id}` },
    ]);
  }

  return {
    channel: "telegram",
    text: lines.join("\n"),
    replyMarkup: buttons.length > 0 ? { inline_keyboard: buttons.slice(0, 8) } : undefined,
  };
}

function formatWhatsAppProperties(properties: Property[], tenantName: string): PropertyChannelMessage {
  const header = `🏠 ${tenantName} — ${properties.length} Properties`;
  const rows = properties.slice(0, 10).map((p) => {
    const beds = p.bedrooms > 0 ? `${p.bedrooms}BR` : p.propertyType;
    const price = formatPrice(p.price, p.currency, p.listingType);
    return {
      id: `prop_${p.id}`,
      title: p.title.slice(0, 24),
      description: `${beds} | ${price} | ${p.locationName}`.slice(0, 72),
    };
  });

  // WhatsApp interactive list message format
  const text = `${header}\n\nSelect a property for details:`;

  return {
    channel: "whatsapp",
    text,
    replyMarkup: {
      type: "list",
      header: { type: "text", text: header },
      body: { text: "Tap below to see available properties" },
      action: {
        button: "Browse Properties",
        sections: [{
          title: "Available Properties",
          rows,
        }],
      },
    },
  };
}

function formatPrice(price: number, currency: string, listingType: ListingType): string {
  const formatted = `${currency} ${price.toLocaleString("en-KE")}`;
  return listingType === "rent" ? `${formatted}/mo` : formatted;
}

function mapRow(row: Record<string, unknown>): Property {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    title: row.title as string,
    description: row.description as string | null,
    propertyType: row.property_type as PropertyType,
    listingType: row.listing_type as ListingType,
    bedrooms: row.bedrooms as number,
    bathrooms: row.bathrooms as number,
    price: Number(row.price),
    currency: row.currency as string,
    locationName: row.location_name as string,
    locationArea: row.location_area as string | null,
    amenities: safeJsonArray(row.amenities as string),
    images: safeJsonArray(row.images as string),
    agentPhone: row.agent_phone as string | null,
    featured: row.featured === 1,
    availability: row.availability as PropertyAvailability,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function safeJsonArray(str: string | null): string[] {
  if (!str) return [];
  try { return JSON.parse(str) as string[]; } catch { return []; }
}
