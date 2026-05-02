// =============================================================================
// Concierge AI — Telegram Channel Adapter (v3 — API 9.6 Optimizations)
// =============================================================================
// Platform-bot model: one @MyConcierge254Bot, multi-tenant routing.
//
// UX Features (v3):
//   - Rich welcome with expandable how-it-works guide
//   - sendMessageDraft for streaming AI responses (Bot API 9.5+)
//   - editMessageText loading pattern ("Thinking…" → real response)
//   - Button styles: primary/success/danger (Bot API 9.4+)
//   - ForceReply with input_field_placeholder for step-by-step flows
//   - CopyTextButton for sharing business links
//   - protect_content for payment-related messages
//   - disable_notification for less important confirmations
//   - Swahili localization for bot description & commands
//   - Domain-specific quick-action inline keyboards after connecting
//   - Bot profile setup (commands, description, short description)
//   - Inline keyboard callbacks for quick actions → synthetic messages
//   - /menu command for quick access to domain actions
//
// Subscriber journey:
//   1. Opens t.me/MyConcierge254Bot?start={tenantSlug}
//   2. Bot receives /start {tenantSlug} → resolves tenant
//   3. Session in SESSION_KV: tg:session:{chatId} → TelegramSession
//   4. Subsequent messages → draft streaming → orchestrator → reply
//   5. /switch, /find, /help, /menu for navigation
// =============================================================================

import type {
  ChannelAdapter,
  ChannelTarget,
  Env,
  InboundMessage,
  OutboundMessage,
  SendResult,
} from "../../shared/types";
import { generateCorrelationId, log } from "../../shared/utils";

// ---------------------------------------------------------------------------
// Telegram Bot API Types (subset)
// ---------------------------------------------------------------------------

interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
  callback_query?: {
    id: string;
    from: TelegramUser;
    message?: TelegramMessage;
    data?: string;
  };
}

interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: { id: number; type: string; first_name?: string; last_name?: string; username?: string };
  date: number;
  edit_date?: number;
  text?: string;
  contact?: { phone_number: string; first_name: string; last_name?: string; user_id?: number };
  sticker?: { emoji?: string };
  voice?: { duration: number };
  video?: { duration: number };
  video_note?: { duration: number };
  photo?: unknown[];
  document?: { file_name?: string };
  location?: { latitude: number; longitude: number };
  forward_date?: number;
  reply_markup?: unknown;
}

interface TelegramUser {
  id: number;
  is_bot: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

interface TelegramSession {
  tenantId: string;
  domainId: string;
  tenantName: string;
  subscriberName?: string;
  startedAt: number;
}

const SESSION_TTL = 60 * 60 * 24 * 30; // 30 days
const SESSION_PREFIX = "tg:session:";

async function getSession(chatId: number, env: Env): Promise<TelegramSession | null> {
  return env.SESSION_KV.get(`${SESSION_PREFIX}${chatId}`, "json");
}

async function setSession(chatId: number, session: TelegramSession, env: Env): Promise<void> {
  await env.SESSION_KV.put(`${SESSION_PREFIX}${chatId}`, JSON.stringify(session), {
    expirationTtl: SESSION_TTL,
  });
}

async function deleteSession(chatId: number, env: Env): Promise<void> {
  await env.SESSION_KV.delete(`${SESSION_PREFIX}${chatId}`);
}

// ---------------------------------------------------------------------------
// Tenant Resolution
// ---------------------------------------------------------------------------

async function resolveTenantBySlug(
  slug: string,
  env: Env,
): Promise<{ tenantId: string; domainId: string; tenantName: string } | null> {
  const cacheKey = `tg:slug:${slug.toLowerCase()}`;
  const cached = await env.CACHE_KV.get(cacheKey, "json");
  if (cached) return cached as { tenantId: string; domainId: string; tenantName: string };

  const row = await env.PLATFORM_DB.prepare(
    `SELECT t.id, t.name, t.domain_id
     FROM tenants t
     WHERE LOWER(REPLACE(REPLACE(t.name, ' ', '-'), '''', '')) = ?
        OR t.id = ?
     LIMIT 1`,
  )
    .bind(slug.toLowerCase(), slug)
    .first<{ id: string; name: string; domain_id: string }>();

  if (!row) return null;

  const result = { tenantId: row.id, domainId: row.domain_id, tenantName: row.name };
  await env.CACHE_KV.put(cacheKey, JSON.stringify(result), { expirationTtl: 300 });
  return result;
}

// ---------------------------------------------------------------------------
// Telegram API Helpers
// ---------------------------------------------------------------------------

function tgApi(env: Env, method: string): string {
  return `${env.TELEGRAM_API}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`;
}

async function tgSend(
  env: Env,
  chatId: number,
  text: string,
  options?: {
    replyMarkup?: unknown;
    parseMode?: string;
    disablePreview?: boolean;
    protectContent?: boolean;
    disableNotification?: boolean;
    forceReply?: { placeholder?: string };
  },
): Promise<{ ok: boolean; messageId?: number }> {
  const body: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: options?.parseMode ?? "HTML",
  };
  if (options?.forceReply) {
    body.reply_markup = {
      force_reply: true,
      input_field_placeholder: options.forceReply.placeholder ?? "Type here...",
    };
  } else if (options?.replyMarkup) {
    body.reply_markup = options.replyMarkup;
  }
  if (options?.disablePreview) body.link_preview_options = { is_disabled: true };
  if (options?.protectContent) body.protect_content = true;
  if (options?.disableNotification) body.disable_notification = true;

  const res = await fetch(tgApi(env, "sendMessage"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    log("error", "Telegram sendMessage failed", { status: res.status, error: errText });
    return { ok: false };
  }

  const result = (await res.json()) as { ok: boolean; result?: { message_id: number } };
  return { ok: result.ok, messageId: result.result?.message_id };
}

async function tgSendAction(env: Env, chatId: number, action: string = "typing"): Promise<void> {
  await fetch(tgApi(env, "sendChatAction"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, action }),
  });
}

/** Send a photo with an optional caption and inline keyboard. */
async function tgSendPhoto(
  env: Env,
  chatId: number,
  photoUrl: string,
  caption?: string,
  options?: { replyMarkup?: unknown; protectContent?: boolean; showCaptionAboveMedia?: boolean },
): Promise<{ ok: boolean; messageId?: number }> {
  const body: Record<string, unknown> = {
    chat_id: chatId,
    photo: photoUrl,
  };
  if (caption) {
    body.caption = caption;
    body.parse_mode = "HTML";
  }
  if (options?.showCaptionAboveMedia) body.show_caption_above_media = true;
  if (options?.replyMarkup) body.reply_markup = options.replyMarkup;
  if (options?.protectContent) body.protect_content = true;

  const res = await fetch(tgApi(env, "sendPhoto"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    log("error", "Telegram sendPhoto failed", { status: res.status, error: errText });
    return { ok: false };
  }

  const result = (await res.json()) as { ok: boolean; result?: { message_id: number } };
  return { ok: result.ok, messageId: result.result?.message_id };
}

/** Send a group of photos as an album (2-10 items). */
async function tgSendMediaGroup(
  env: Env,
  chatId: number,
  media: Array<{ url: string; caption?: string }>,
): Promise<{ ok: boolean }> {
  if (media.length < 2) return { ok: false };
  const items = media.slice(0, 10).map((m, i) => ({
    type: "photo" as const,
    media: m.url,
    ...(m.caption ? { caption: m.caption, parse_mode: "HTML" } : {}),
    ...(i === 0 ? { show_caption_above_media: true } : {}),
  }));

  const res = await fetch(tgApi(env, "sendMediaGroup"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, media: items }),
  });

  if (!res.ok) {
    const errText = await res.text();
    log("error", "Telegram sendMediaGroup failed", { status: res.status, error: errText });
    return { ok: false };
  }
  return { ok: true };
}

/** Send a venue (hotel location) with name and address. */
async function tgSendVenue(
  env: Env,
  chatId: number,
  venue: { latitude: number; longitude: number; title: string; address: string },
  options?: { replyMarkup?: unknown },
): Promise<{ ok: boolean }> {
  const body: Record<string, unknown> = {
    chat_id: chatId,
    latitude: venue.latitude,
    longitude: venue.longitude,
    title: venue.title,
    address: venue.address,
  };
  if (options?.replyMarkup) body.reply_markup = options.replyMarkup;

  const res = await fetch(tgApi(env, "sendVenue"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: res.ok };
}

/** Send a reply keyboard (persistent keyboard below input). */
function replyKeyboard(
  buttons: string[][],
  options?: { placeholder?: string; oneTime?: boolean; requestContact?: boolean },
) {
  return {
    keyboard: buttons.map((row) =>
      row.map((text) => {
        if (options?.requestContact && text.includes("📱")) {
          return { text, request_contact: true };
        }
        return { text };
      }),
    ),
    resize_keyboard: true,
    one_time_keyboard: options?.oneTime ?? false,
    input_field_placeholder: options?.placeholder ?? "Type a message...",
  };
}

async function tgAnswerCallback(
  env: Env,
  callbackQueryId: string,
  text?: string,
  showAlert?: boolean,
): Promise<void> {
  await fetch(tgApi(env, "answerCallbackQuery"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      callback_query_id: callbackQueryId,
      text,
      show_alert: showAlert ?? false,
    }),
  });
}

/** Edit an existing message text — used for loading placeholder → real response pattern */
export async function tgEditMessage(
  env: Env,
  chatId: number,
  messageId: number,
  text: string,
  options?: { replyMarkup?: unknown; parseMode?: string; disablePreview?: boolean },
): Promise<boolean> {
  const body: Record<string, unknown> = {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: options?.parseMode ?? "HTML",
  };
  if (options?.replyMarkup) body.reply_markup = options.replyMarkup;
  if (options?.disablePreview) body.link_preview_options = { is_disabled: true };

  const res = await fetch(tgApi(env, "editMessageText"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.ok;
}

async function tgSendDraft(
  env: Env,
  chatId: number,
  draftId: number,
  text: string,
): Promise<boolean> {
  const res = await fetch(tgApi(env, "sendMessageDraft"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      draft_id: draftId,
      text,
      parse_mode: "HTML",
    }),
  });
  return res.ok;
}

// ---------------------------------------------------------------------------
// HTML Escaping
// ---------------------------------------------------------------------------

function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ---------------------------------------------------------------------------
// Domain → Emoji & Quick Actions
// ---------------------------------------------------------------------------

const DOMAIN_META: Record<string, { emoji: string; label: string; quickActions: { text: string; data: string }[] }> = {
  hotel: {
    emoji: "🏨",
    label: "Hotel",
    quickActions: [
      { text: "🛏 Check Availability", data: "qa:check_availability" },
      { text: "💰 Prices & Rates", data: "qa:get_price" },
      { text: "� Browse Rooms", data: "qa:browse_rooms" },
      { text: "�📅 Make a Booking", data: "qa:make_booking" },
      { text: "📍 Amenities & Info", data: "qa:amenities_query" },
    ],
  },
};

function getDomainMeta(domainId: string) {
  return DOMAIN_META[domainId] ?? { emoji: "🏢", label: "Business", quickActions: [] };
}

// ---------------------------------------------------------------------------
// Inline Keyboard Builders
// ---------------------------------------------------------------------------

type InlineBtn = {
  text: string;
  callback_data?: string;
  url?: string;
  style?: "primary" | "success" | "danger";
  copy_text?: { text: string };
};

function inlineKb(rows: InlineBtn[][]) {
  return {
    inline_keyboard: rows.map((row) =>
      row.map((btn) => {
        const b: Record<string, unknown> = { text: btn.text };
        if (btn.callback_data) b.callback_data = btn.callback_data;
        if (btn.url) b.url = btn.url;
        if (btn.style) b.style = btn.style;
        if (btn.copy_text) b.copy_text = btn.copy_text;
        return b;
      }),
    ),
  };
}

function quickActionsKeyboard(domainId: string, includeNav: boolean = true) {
  const meta = getDomainMeta(domainId);
  const rows: InlineBtn[][] = meta.quickActions.map((a) => [
    { text: a.text, callback_data: a.data, style: "primary" as const },
  ]);
  if (includeNav) {
    rows.push([
      { text: "🔄 Switch Business", callback_data: "cmd:switch", style: "danger" as const },
      { text: "❓ Help", callback_data: "cmd:help" },
    ]);
  }
  return inlineKb(rows);
}

// Quick-action intent → natural language mapping
const INTENT_MESSAGES: Record<string, string> = {
  check_availability: "Do you have rooms available?",
  get_price: "What are your prices?",
  browse_rooms: "Show me your rooms with photos",
  make_booking: "I'd like to make a booking",
  amenities_query: "What amenities do you have?",
  request_airport_pickup: "I need an airport pickup, what are the options?",
  book_appointment: "I'd like to book an appointment",
  get_services: "What services do you offer and how much do they cost?",
  check_doctor_available: "Which doctors are available?",
  get_directions: "Where are you located?",
  browse_listings: "Show me available properties",
  book_viewing: "I'd like to book a property viewing",
  neighborhood_query: "Tell me about the neighborhood",
  pay_rent: "I want to pay my rent",
  check_balance: "What's my balance?",
  maintenance_request: "I need to report a maintenance issue",
  request_receipt: "Can I get a receipt?",
  browse_products: "What products do you have?",
  order_status: "What's my order status?",
  contact_support: "I need help with something",
};

// ==========================================================================
// Command Handlers
// ==========================================================================

// ---------------------------------------------------------------------------
// Category Browsing Keyboard
// ---------------------------------------------------------------------------

function categoryKeyboard(): ReturnType<typeof inlineKb> {
  return inlineKb([
    [
      { text: "🏨 Hotels", callback_data: "browse:hotel", style: "primary" },
    ],
    [
      { text: "🔍 Search by Name", callback_data: "cmd:find_prompt" },
    ],
  ]);
}

async function handleStart(
  chatId: number,
  payload: string | undefined,
  user: TelegramUser,
  env: Env,
): Promise<void> {
  if (!payload) {
    // --- First-time / no-context welcome ---
    const welcomeText =
      `<b>Welcome to Concierge</b> 🌍\n\n` +
      `Book hotel rooms, check availability, and pay via M-Pesa — all right here.\n\n` +
      `<b>How can I help you today?</b>`;

    await tgSend(env, chatId, welcomeText, {
      replyMarkup: categoryKeyboard(),
    });
    return;
  }

  // --- Deep link: resolve tenant ---
  await tgSendAction(env, chatId);

  const tenant = await resolveTenantBySlug(payload, env);
  if (!tenant) {
    await tgSend(env, chatId,
      `I couldn't find a business called "<b>${esc(payload)}</b>".\n\n` +
      `It may not be on Concierge yet, or the link might be wrong.`,
      {
        replyMarkup: inlineKb([
          [{ text: "🔍 Search Instead", callback_data: "cmd:find_prompt", style: "primary" }],
          [{ text: "🔄 Try Again", callback_data: "cmd:start" }],
        ]),
      },
    );
    return;
  }

  // Create/update session
  try {
    await setSession(chatId, {
      tenantId: tenant.tenantId,
      domainId: tenant.domainId,
      tenantName: tenant.tenantName,
      subscriberName: [user.first_name, user.last_name].filter(Boolean).join(" "),
      startedAt: Date.now(),
    }, env);
  } catch (err) {
    log("warn", "Failed to create Telegram session", { chatId, error: String(err) });
    await tgSend(env, chatId, `⚠️ Something went wrong connecting you. Please try again.`);
    return;
  }

  // --- Connected! Show domain-specific welcome ---
  const meta = getDomainMeta(tenant.domainId);

  // Send welcome with inline quick actions
  await tgSend(env, chatId,
    `${meta.emoji} <b>Connected to ${esc(tenant.tenantName)}</b>\n\n` +
    `You can now chat directly with this ${meta.label.toLowerCase()}. ` +
    `Ask questions, make bookings, or pay — I'll handle everything.\n\n` +
    `What would you like to do?`,
    { replyMarkup: quickActionsKeyboard(tenant.domainId) },
  );

  // Also set a persistent reply keyboard for quick access without scrolling
  await tgSend(env, chatId,
    `<i>💡 Use the buttons below for quick access anytime:</i>`,
    {
      replyMarkup: replyKeyboard(
        [
          ["🛏 Rooms", "💰 Prices"],
          ["📅 Book Now", "📍 Location"],
          ["📱 Share My Number"],
        ],
        { placeholder: "Ask me anything about " + tenant.tenantName + "..." },
      ),
      disableNotification: true,
    },
  );
}

// ---------------------------------------------------------------------------
// Browse businesses by category
// ---------------------------------------------------------------------------

async function handleBrowse(chatId: number, domainId: string, env: Env): Promise<void> {
  await tgSendAction(env, chatId);
  const meta = getDomainMeta(domainId);

  const results = await env.PLATFORM_DB.prepare(
    `SELECT id, name, domain_id FROM tenants
     WHERE domain_id = ? AND status = 'active'
     ORDER BY name LIMIT 10`,
  )
    .bind(domainId)
    .all<{ id: string; name: string; domain_id: string }>();

  if (!results.results || results.results.length === 0) {
    await tgSend(env, chatId,
      `${meta.emoji} <b>${meta.label}</b>\n\n` +
      `No ${meta.label.toLowerCase()} businesses on Concierge yet.\n\n` +
      `Own a ${meta.label.toLowerCase()} business? Register at Concierge to get listed!`,
      {
        replyMarkup: inlineKb([
          [{ text: "🔍 Search by Name", callback_data: "cmd:find_prompt", style: "primary" }],
          [{ text: "⬅️ Back to Categories", callback_data: "cmd:start" }],
        ]),
      },
    );
    return;
  }

  const buttons: InlineBtn[][] = results.results.map((t) => [
    { text: `${meta.emoji} ${t.name}`, callback_data: `connect:${t.id}`, style: "success" as const },
  ]);
  buttons.push([{ text: "⬅️ Back to Categories", callback_data: "cmd:start" }]);

  await tgSend(env, chatId,
    `${meta.emoji} <b>${meta.label} Businesses</b>\n\n` +
    `Tap a business to connect and start chatting:`,
    { replyMarkup: inlineKb(buttons) },
  );
}

async function handleHelp(chatId: number, session: TelegramSession | null, env: Env): Promise<void> {
  if (session) {
    const meta = getDomainMeta(session.domainId);
    await tgSend(env, chatId,
      `${meta.emoji} <b>Connected to ${esc(session.tenantName)}</b>\n\n` +
      `Just type your question or request naturally — I understand conversational messages.\n\n` +
      `<b>Examples:</b>\n` +
      `• "Do you have rooms available this weekend?"\n` +
      `• "How much is a consultation?"\n` +
      `• "I want to pay rent"\n\n` +
      `<b>Commands:</b>\n` +
      `/menu — Quick actions for this business\n` +
      `/switch — Connect to a different business\n` +
      `/find — Search for businesses\n` +
      `/status — Your current session\n` +
      `/start — Return to the beginning`,
      {
        replyMarkup: inlineKb([
          [{ text: "📋 Quick Actions", callback_data: "cmd:menu", style: "primary" }],
          [{ text: "🔄 Switch Business", callback_data: "cmd:switch", style: "danger" }],
        ]),
      },
    );
  } else {
    await tgSend(env, chatId,
      `<b>How to use Concierge</b>\n\n` +
      `Concierge lets you chat with real businesses — book hotels, see doctors, pay rent, order products — all through this bot.\n\n` +
      `<b>Get started:</b> Pick a category below to find businesses near you.\n\n` +
      `<blockquote expandable>` +
      `<b>Once connected to a business, you can:</b>\n\n` +
      `💬 Chat naturally — ask anything like "Do you have rooms this weekend?"\n` +
      `💳 Pay via M-Pesa right in the chat\n` +
      `📋 Use quick-action buttons for common tasks\n` +
      `🔄 Switch between businesses anytime with /switch\n\n` +
      `Your chats are private — each business only sees messages you send to them.` +
      `</blockquote>`,
      {
        replyMarkup: categoryKeyboard(),
      },
    );
  }
}

async function handleMenu(chatId: number, session: TelegramSession | null, env: Env): Promise<void> {
  if (!session) {
    await tgSend(env, chatId,
      `You're not connected to a business yet.\n\n<b>Browse by category:</b>`,
      {
        replyMarkup: categoryKeyboard(),
      },
    );
    return;
  }

  const meta = getDomainMeta(session.domainId);
  await tgSend(env, chatId,
    `${meta.emoji} <b>${esc(session.tenantName)}</b> — Quick Actions`,
    { replyMarkup: quickActionsKeyboard(session.domainId) },
  );
}

async function handleSwitch(chatId: number, env: Env): Promise<void> {
  const session = await getSession(chatId, env);
  const wasConnected = session ? esc(session.tenantName) : null;
  await deleteSession(chatId, env);

  // Remove persistent reply keyboard and show category navigation
  await tgSend(env, chatId,
    wasConnected
      ? `Disconnected from <b>${wasConnected}</b>.\n\n<b>What would you like to do next?</b>`
      : `No active session.\n\n<b>What are you looking for?</b>`,
    {
      replyMarkup: { remove_keyboard: true },
      disableNotification: true,
    },
  );

  await tgSend(env, chatId,
    `<b>Browse businesses:</b>`,
    { replyMarkup: categoryKeyboard() },
  );
}

async function handleStatus(chatId: number, session: TelegramSession | null, env: Env): Promise<void> {
  if (!session) {
    await tgSend(env, chatId,
      `<b>Session:</b> Not connected\n\nPick a category to find a business:`,
      {
        replyMarkup: categoryKeyboard(),
      },
    );
  } else {
    const meta = getDomainMeta(session.domainId);
    const since = new Date(session.startedAt).toLocaleDateString("en-KE", {
      day: "numeric", month: "short", year: "numeric",
    });
    await tgSend(env, chatId,
      `<b>Your Session</b>\n\n` +
      `${meta.emoji} Business: <b>${esc(session.tenantName)}</b>\n` +
      `📂 Type: ${meta.label}\n` +
      `📅 Connected: ${since}` +
      (session.subscriberName ? `\n👤 Name: ${esc(session.subscriberName)}` : ""),
      {
        replyMarkup: inlineKb([
          [{ text: "📋 Quick Actions", callback_data: "cmd:menu", style: "primary" }],
          [
            { text: "📋 Copy Link", copy_text: { text: `https://t.me/MyConcierge254Bot?start=${session.tenantId}` } },
            { text: "🔄 Switch", callback_data: "cmd:switch", style: "danger" },
          ],
        ]),
      },
    );
  }
}

async function handleFind(chatId: number, query: string | undefined, env: Env): Promise<void> {
  if (!query) {
    await tgSend(env, chatId,
      `<b>Search for a business</b>\n\n` +
      `Type the name or category below:\n\n` +
      `<i>Examples: hotel nairobi, savanna hotel, hotel mombasa</i>`,
      {
        forceReply: { placeholder: "Business name or category..." },
      },
    );
    return;
  }

  await tgSendAction(env, chatId);

  const results = await env.PLATFORM_DB.prepare(
    `SELECT id, name, domain_id FROM tenants
     WHERE (LOWER(name) LIKE ? OR LOWER(domain_id) LIKE ?)
       AND status = 'active'
     ORDER BY name LIMIT 5`,
  )
    .bind(`%${query.toLowerCase()}%`, `%${query.toLowerCase()}%`)
    .all<{ id: string; name: string; domain_id: string }>();

  if (!results.results || results.results.length === 0) {
    await tgSend(env, chatId,
      `No businesses found for "<b>${esc(query)}</b>".\n\n` +
      `Try browsing by category instead:`,
      {
        replyMarkup: inlineKb([
          [{ text: "🔍 Try Another Search", callback_data: "cmd:find_prompt", style: "primary" }],
          [{ text: "⬅️ Browse Categories", callback_data: "cmd:start" }],
        ]),
      },
    );
    return;
  }

  const buttons = results.results.map((t) => {
    const meta = getDomainMeta(t.domain_id);
    return [{ text: `${meta.emoji} ${t.name}`, callback_data: `connect:${t.id}`, style: "success" as const }];
  });

  await tgSend(env, chatId,
    `Found <b>${results.results.length}</b> business${results.results.length > 1 ? "es" : ""}:`,
    { replyMarkup: inlineKb(buttons) },
  );
}

async function handleHowToConnect(chatId: number, env: Env): Promise<void> {
  await tgSend(env, chatId,
    `<b>What is Concierge?</b>\n\n` +
    `Concierge is like WhatsApp for businesses — but smarter. ` +
    `You chat with an AI assistant that can answer questions, take bookings, and process M-Pesa payments for real local businesses.\n\n` +
    `<b>What can you do?</b>\n` +
    `🏨 Book a hotel room\n` +
    `💰 Pay deposits via M-Pesa\n` +
    `📋 Check availability & prices\n` +
    `🛎 Request amenities & services\n\n` +
    `<b>Get started:</b>`,
    {
      replyMarkup: categoryKeyboard(),
    },
  );
}

/** Send a visual room gallery — album format for multiple rooms, fallback to individual. */
async function sendRoomGallery(chatId: number, tenantId: string, tenantName: string, env: Env): Promise<void> {
  const rooms = await env.PLATFORM_DB.prepare(
    `SELECT id, name, description, price, currency, image_r2_key
     FROM catalogue_items
     WHERE tenant_id = ? AND category = 'Rooms' AND status = 'active'
     ORDER BY price ASC LIMIT 5`,
  )
    .bind(tenantId)
    .all<{ id: string; name: string; description: string | null; price: number; currency: string; image_r2_key: string | null }>();

  if (!rooms.results || rooms.results.length === 0) {
    await tgSend(env, chatId,
      `📸 No room photos available yet for <b>${esc(tenantName)}</b>.\n\nAsk me about rooms and I'll describe them!`,
    );
    return;
  }

  // Separate rooms with photos from those without
  const withPhotos = rooms.results.filter((r) => r.image_r2_key);
  const withoutPhotos = rooms.results.filter((r) => !r.image_r2_key);

  // If 2+ rooms have photos, send as album (better UX — grouped in one message)
  if (withPhotos.length >= 2) {
    const albumMedia = withPhotos.map((room, i) => {
      const price = `${room.currency} ${room.price.toLocaleString("en-KE")}`;
      const caption = i === 0
        ? `🏨 <b>${esc(tenantName)} — Our Rooms</b>\n\n` +
          `🛏 <b>${esc(room.name)}</b> — ${price}/night${room.description ? `\n${esc(room.description)}` : ""}`
        : `🛏 <b>${esc(room.name)}</b> — ${price}/night${room.description ? `\n${esc(room.description)}` : ""}`;
      return { url: room.image_r2_key!, caption };
    });

    await tgSendMediaGroup(env, chatId, albumMedia);

    // Follow up with booking buttons for each room
    const bookingButtons: InlineBtn[][] = withPhotos.map((room) => [
      { text: `📅 Book ${room.name}`, callback_data: `book_room_${room.id}`, style: "success" as const },
    ]);
    bookingButtons.push([
      { text: "💬 Ask About Rooms", callback_data: "qa:check_availability", style: "primary" },
    ]);

    await tgSend(env, chatId,
      `<b>Tap to book:</b>`,
      { replyMarkup: inlineKb(bookingButtons), disableNotification: true },
    );
  } else {
    // Fewer than 2 photos — send individually with captions above media
    await tgSend(env, chatId,
      `📸 <b>${esc(tenantName)} — Our Rooms</b>\n\nHere's what we have:`,
      { disableNotification: true },
    );

    for (const room of withPhotos) {
      const price = `${room.currency} ${room.price.toLocaleString("en-KE")}`;
      const caption = `🏨 <b>${esc(room.name)}</b>\n💰 ${price}/night${room.description ? `\n\n${esc(room.description)}` : ""}`;

      await tgSendPhoto(env, chatId, room.image_r2_key!, caption, {
        showCaptionAboveMedia: true,
        replyMarkup: inlineKb([[
          { text: `📅 Book ${room.name}`, callback_data: `book_room_${room.id}`, style: "success" },
          { text: `ℹ️ More Info`, callback_data: `cat_info_${room.id}` },
        ]]),
      });
    }
  }

  // Send text-only cards for rooms without photos
  for (const room of withoutPhotos) {
    const price = `${room.currency} ${room.price.toLocaleString("en-KE")}`;
    await tgSend(env, chatId,
      `🛏 <b>${esc(room.name)}</b>\n💰 ${price}/night${room.description ? `\n\n${esc(room.description)}` : ""}`,
      {
        replyMarkup: inlineKb([[
          { text: `📅 Book ${room.name}`, callback_data: `book_room_${room.id}`, style: "success" },
        ]]),
      },
    );
  }
}

/** Send hotel location from tenant config or default Nairobi coordinates. */
async function sendHotelLocation(
  chatId: number,
  tenantId: string,
  tenantName: string,
  env: Env,
): Promise<void> {
  // Try to get location from tenant metadata (if stored)
  const tenant = await env.PLATFORM_DB.prepare(
    `SELECT metadata FROM tenants WHERE id = ?`,
  ).bind(tenantId).first<{ metadata: string | null }>();

  let lat = -1.2921; // Default: Nairobi CBD
  let lon = 36.8219;
  let address = "Nairobi, Kenya";

  if (tenant?.metadata) {
    try {
      const meta = JSON.parse(tenant.metadata);
      if (meta.latitude && meta.longitude) {
        lat = meta.latitude;
        lon = meta.longitude;
      }
      if (meta.address) address = meta.address;
    } catch { /* use defaults */ }
  }

  await tgSendVenue(env, chatId, {
    latitude: lat,
    longitude: lon,
    title: tenantName,
    address,
  }, {
    replyMarkup: inlineKb([
      [{ text: "🗺 Open in Maps", url: `https://www.google.com/maps?q=${lat},${lon}` }],
      [{ text: "🚕 Request Airport Pickup", callback_data: "qa:request_airport_pickup", style: "primary" }],
    ]),
  });
}

// ==========================================================================
// Adapter Implementation
// ==========================================================================

export const telegramAdapter: ChannelAdapter = {
  id: "telegram",

  async handleVerification(_request: Request, _env: Env): Promise<Response | null> {
    return null;
  },

  async verifyWebhook(request: Request, env: Env): Promise<boolean> {
    const secretToken = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
    if (!secretToken) {
      log("warn", "Telegram webhook missing secret token header");
      return false;
    }

    // Constant-time comparison — use bot ID as secret token
    const expected = env.TELEGRAM_BOT_TOKEN.split(":")[0];
    if (secretToken.length !== expected.length) return false;
    const a = new TextEncoder().encode(secretToken);
    const b = new TextEncoder().encode(expected);
    let mismatch = 0;
    for (let i = 0; i < a.length; i++) {
      mismatch |= a[i] ^ b[i];
    }
    return mismatch === 0;
  },

  async parseInbound(request: Request, env: Env): Promise<InboundMessage | null> {
    const update = (await request.json()) as TelegramUpdate;

    // --- Ignore edited messages to prevent duplicate processing ---
    if (update.edited_message) {
      log("info", "Ignoring edited message", { chatId: update.edited_message.chat.id });
      return null;
    }

    // --- Callback queries (inline button taps) ---
    if (update.callback_query) {
      const cb = update.callback_query;
      const chatId = cb.message?.chat.id;
      if (!chatId) return null;

      const data = cb.data ?? "";
      const user = cb.from;

      // Quick action callbacks → convert to synthetic inbound message for orchestrator
      if (data.startsWith("qa:")) {
        const intentHint = data.slice(3);
        const session = await getSession(chatId, env);

        if (!session) {
          await tgAnswerCallback(env, cb.id, "Not connected yet");
          await tgSend(env, chatId,
            `First, connect to a business:\n\n<b>What are you looking for?</b>`,
            { replyMarkup: categoryKeyboard() },
          );
          return null;
        }

        // Special: browse_rooms sends room gallery directly from catalogue
        if (intentHint === "browse_rooms") {
          await tgAnswerCallback(env, cb.id, "Loading rooms…");
          await sendRoomGallery(chatId, session.tenantId, session.tenantName, env);
          return null;
        }

        await tgAnswerCallback(env, cb.id);
        await tgSendAction(env, chatId);

        const messageText = INTENT_MESSAGES[intentHint] ?? intentHint.replace(/_/g, " ");

        return {
          correlationId: generateCorrelationId(),
          channelType: "telegram",
          channelId: `tg:${session.tenantId}`,
          tenantId: session.tenantId,
          domainId: session.domainId,
          senderId: String(chatId),
          senderPhone: null,
          body: messageText,
          timestamp: Date.now(),
          isInternal: false,
          metadata: {
            telegramUserId: user.id,
            telegramUsername: user.username,
            telegramName: [user.first_name, user.last_name].filter(Boolean).join(" "),
            telegramChatId: chatId,
            telegramMessageId: cb.message?.message_id,
            quickAction: intentHint,
            languageCode: user.language_code,
          },
        };
      }

      // --- Command callbacks (cmd:*) ---
      if (data.startsWith("cmd:")) {
        const cmd = data.slice(4);
        await tgAnswerCallback(env, cb.id);

        switch (cmd) {
          case "find_prompt":
            await tgSend(env, chatId,
              `🔍 <b>Search for a business</b>\n\nType the name or category below:`,
              { forceReply: { placeholder: "e.g. hotel nairobi, savanna hotel..." } },
            );
            return null;
          case "how_to_connect":
            await handleHowToConnect(chatId, env);
            return null;
          case "start":
            await handleStart(chatId, undefined, user, env);
            return null;
          case "help":
            await handleHelp(chatId, await getSession(chatId, env), env);
            return null;
          case "menu":
            await handleMenu(chatId, await getSession(chatId, env), env);
            return null;
          case "switch":
            await handleSwitch(chatId, env);
            return null;
          case "status":
            await handleStatus(chatId, await getSession(chatId, env), env);
            return null;
          default:
            return null;
        }
      }

      // --- Browse by category ---
      if (data.startsWith("browse:")) {
        const domainId = data.slice("browse:".length);
        await tgAnswerCallback(env, cb.id);
        await handleBrowse(chatId, domainId, env);
        return null;
      }

      // --- Connect to a business (from /find or browse results) ---
      if (data.startsWith("connect:")) {
        const tenantId = data.slice("connect:".length);
        await tgAnswerCallback(env, cb.id, "Connecting...");
        await tgSendAction(env, chatId);

        const tenant = await resolveTenantBySlug(tenantId, env);
        if (!tenant) {
          await tgSend(env, chatId, "Sorry, that business is no longer available.");
          return null;
        }

        try {
          await setSession(chatId, {
            tenantId: tenant.tenantId,
            domainId: tenant.domainId,
            tenantName: tenant.tenantName,
            subscriberName: [user.first_name, user.last_name].filter(Boolean).join(" "),
            startedAt: Date.now(),
          }, env);
        } catch (err) {
          log("warn", "Failed to create Telegram session via callback", { chatId, error: String(err) });
          await tgSend(env, chatId, `⚠️ Something went wrong connecting you. Please try again.`);
          return null;
        }

        const meta = getDomainMeta(tenant.domainId);
        await tgSend(env, chatId,
          `${meta.emoji} <b>Connected to ${esc(tenant.tenantName)}</b>\n\n` +
          `What would you like to do?`,
          { replyMarkup: quickActionsKeyboard(tenant.domainId) },
        );

        // Set persistent reply keyboard
        await tgSend(env, chatId,
          `<i>💡 Quick access buttons are now available below:</i>`,
          {
            replyMarkup: replyKeyboard(
              [["🛏 Rooms", "💰 Prices"], ["📅 Book Now", "📍 Location"], ["📱 Share My Number"]],
              { placeholder: "Ask me anything about " + tenant.tenantName + "..." },
            ),
            disableNotification: true,
          },
        );
        return null;
      }

      // --- Book room from gallery (book_room_{id}) ---
      if (data.startsWith("book_room_")) {
        const session = await getSession(chatId, env);
        if (!session) {
          await tgAnswerCallback(env, cb.id, "Connect to a hotel first");
          return null;
        }
        await tgAnswerCallback(env, cb.id, "Starting booking…");
        await tgSendAction(env, chatId);

        const roomId = data.slice("book_room_".length);
        const room = await env.PLATFORM_DB.prepare(
          `SELECT name, price, currency FROM catalogue_items WHERE id = ? AND tenant_id = ?`,
        ).bind(roomId, session.tenantId).first<{ name: string; price: number; currency: string }>();

        const roomName = room ? room.name : "this room";
        return {
          correlationId: generateCorrelationId(),
          channelType: "telegram",
          channelId: `tg:${session.tenantId}`,
          tenantId: session.tenantId,
          domainId: session.domainId,
          senderId: String(chatId),
          senderPhone: null,
          body: `I'd like to book the ${roomName}`,
          timestamp: Date.now(),
          isInternal: false,
          metadata: {
            telegramUserId: user.id,
            telegramUsername: user.username,
            telegramName: [user.first_name, user.last_name].filter(Boolean).join(" "),
            telegramChatId: chatId,
            quickAction: "make_booking",
            roomId,
            languageCode: user.language_code,
          },
        };
      }

      // Unknown callback
      await tgAnswerCallback(env, cb.id);
      return null;
    }

    // --- Text messages ---
    const msg = update.message;
    if (!msg || !msg.from) return null;

    const chatId = msg.chat.id;
    const user = msg.from;

    // --- Block group/supergroup/channel messages (private chats only) ---
    if (msg.chat.type !== "private") {
      log("info", "Ignoring non-private chat message", { chatId, chatType: msg.chat.type });
      return null;
    }

    // --- Per-chat rate limit: max 12 messages per minute ---
    const rlKey = `tg:rl:${chatId}`;
    const rlRaw = await env.CACHE_KV.get(rlKey);
    const rlCount = rlRaw ? parseInt(rlRaw, 10) : 0;
    if (rlCount >= 12) {
      await tgSend(env, chatId,
        `⏳ You're sending messages too quickly. Please wait a moment and try again.`,
        { disableNotification: true },
      );
      return null;
    }
    await env.CACHE_KV.put(rlKey, String(rlCount + 1), { expirationTtl: 60 });

    // --- Contact shared via request_contact button ---
    if (msg.contact) {
      const session = await getSession(chatId, env);
      if (!session) return null;

      const rawPhone = msg.contact.phone_number.startsWith("+")
        ? msg.contact.phone_number
        : `+${msg.contact.phone_number}`;

      // Validate E.164 format (Kenya: +254XXXXXXXXX)
      const phone = /^\+[1-9]\d{7,14}$/.test(rawPhone) ? rawPhone : null;
      if (!phone) {
        await tgSend(env, chatId,
          `❌ That phone number doesn't look right. Please share a valid number starting with your country code (e.g. +254...).`,
        );
        return null;
      }

      // Store phone in session KV for M-Pesa flows
      try {
        await env.SESSION_KV.put(
          `tg:phone:${chatId}`,
          phone,
          { expirationTtl: SESSION_TTL },
        );
      } catch (err) {
        log("warn", "Failed to persist phone in KV", { chatId, error: String(err) });
        await tgSend(env, chatId,
          `⚠️ Couldn't save your number right now. Please try again in a moment.`,
        );
        return null;
      }

      await tgSend(env, chatId,
        `✅ <b>Phone saved:</b> ${esc(phone)}\n\n` +
        `I'll use this number for M-Pesa payments. You won't need to type it again!`,
        {
          replyMarkup: replyKeyboard(
            [["🛏 Rooms", "💰 Prices"], ["📅 Book Now", "📍 Location"]],
            { placeholder: "What would you like to do?" },
          ),
          disableNotification: true,
        },
      );
      return null;
    }

    // --- Handle non-text message types with friendly feedback ---
    if (!msg.text) {
      const mediaType = msg.sticker ? "sticker"
        : msg.voice ? "voice message"
        : msg.video || msg.video_note ? "video"
        : msg.photo ? "photo"
        : msg.document ? "document"
        : msg.location ? "location"
        : "media";

      await tgSend(env, chatId,
        `I can only process text messages right now. ` +
        `You sent a <b>${mediaType}</b> — try typing your question instead! 💬`,
        { disableNotification: true },
      );
      return null;
    }

    const text = msg.text.trim();

    // --- Guard: empty or whitespace-only messages ---
    if (!text) return null;

    // --- Guard: excessively long messages (max 2000 chars for AI processing) ---
    if (text.length > 2000) {
      await tgSend(env, chatId,
        `That message is too long for me to process (${text.length} chars). ` +
        `Please keep it under 2000 characters — short questions work best! ✂️`,
      );
      return null;
    }

    // --- Command routing ---
    if (text.startsWith("/")) {
      const [cmd, ...args] = text.split(/\s+/);
      const command = cmd.toLowerCase().replace(/@\w+$/, ""); // strip @botname
      const arg = args.join(" ");

      switch (command) {
        case "/start":
          await handleStart(chatId, arg || undefined, user, env);
          return null;
        case "/help":
          await handleHelp(chatId, await getSession(chatId, env), env);
          return null;
        case "/menu":
          await handleMenu(chatId, await getSession(chatId, env), env);
          return null;
        case "/switch":
          await handleSwitch(chatId, env);
          return null;
        case "/status":
          await handleStatus(chatId, await getSession(chatId, env), env);
          return null;
        case "/find":
          await handleFind(chatId, arg || undefined, env);
          return null;
        default:
          break; // Unknown command → treat as regular message
      }
    }

    // --- Regular message → route to tenant orchestrator ---
    const session = await getSession(chatId, env);
    if (!session) {
      // --- Friendly discovery instead of dead-end ---
      await tgSend(env, chatId,
        `I'd love to help! First, let's find you a business to chat with.\n\n` +
        `<b>What are you looking for?</b>`,
        {
          replyMarkup: categoryKeyboard(),
        },
      );
      return null;
    }

    // --- Handle persistent reply keyboard shortcuts ---
    const keyboardShortcuts: Record<string, string> = {
      "🛏 Rooms": "browse_rooms",
      "💰 Prices": "get_price",
      "📅 Book Now": "make_booking",
      "📍 Location": "get_directions",
    };

    const shortcutIntent = keyboardShortcuts[text];
    if (shortcutIntent) {
      // "Browse Rooms" goes to gallery directly
      if (shortcutIntent === "browse_rooms") {
        await tgSendAction(env, chatId);
        await sendRoomGallery(chatId, session.tenantId, session.tenantName, env);
        return null;
      }
      // "Location" sends venue if we have coordinates
      if (shortcutIntent === "get_directions") {
        await tgSendAction(env, chatId);
        await sendHotelLocation(chatId, session.tenantId, session.tenantName, env);
        return null;
      }
      // Other shortcuts → route as natural text to orchestrator
      const messageText = INTENT_MESSAGES[shortcutIntent] ?? text;
      return {
        correlationId: generateCorrelationId(),
        channelType: "telegram",
        channelId: `tg:${session.tenantId}`,
        tenantId: session.tenantId,
        domainId: session.domainId,
        senderId: String(chatId),
        senderPhone: null,
        body: messageText,
        timestamp: Date.now(),
        isInternal: false,
        metadata: {
          telegramUserId: user.id,
          telegramUsername: user.username,
          telegramName: [user.first_name, user.last_name].filter(Boolean).join(" "),
          telegramChatId: chatId,
          telegramMessageId: msg.message_id,
          quickAction: shortcutIntent,
          languageCode: user.language_code,
        },
      };
    }

    // --- Handle "Share My Number" reply keyboard button (request_contact) ---
    if (text === "📱 Share My Number") {
      await tgSend(env, chatId,
        `📱 <b>Share your phone number</b>\n\n` +
        `Tap the button below to share your number securely for M-Pesa payments. ` +
        `This saves you typing it manually each time.`,
        {
          replyMarkup: replyKeyboard(
            [["📱 Share My Number"]],
            { placeholder: "Tap the button to share your number", oneTime: true, requestContact: true },
          ),
        },
      );
      return null;
    }

    // Send draft "thinking" indicator while orchestrator processes
    const draftId = Date.now() % 2147483647 || 1;
    await tgSendDraft(env, chatId, draftId, "✨ <i>Thinking…</i>");

    return {
      correlationId: generateCorrelationId(),
      channelType: "telegram",
      channelId: `tg:${session.tenantId}`,
      tenantId: session.tenantId,
      domainId: session.domainId,
      senderId: String(chatId),
      senderPhone: null,
      body: text,
      timestamp: msg.date * 1000,
      isInternal: false,
      metadata: {
        telegramUserId: user.id,
        telegramUsername: user.username,
        telegramName: [user.first_name, user.last_name].filter(Boolean).join(" "),
        telegramChatId: chatId,
        telegramMessageId: msg.message_id,
        languageCode: user.language_code,
      },
    };
  },

  async sendOutbound(
    target: ChannelTarget,
    message: OutboundMessage,
    env: Env,
  ): Promise<SendResult> {
    const chatId = parseInt(target.recipientId, 10);
    if (isNaN(chatId)) {
      return { ok: false, error: "Invalid Telegram chat ID" };
    }

    // Detect payment-related messages for protect_content
    const isPaymentRelated = /\b(m-pesa|mpesa|pay|payment|invoice|receipt|balance|transaction)\b/i
      .test(message.body);

    // Build reply markup for buttons with styles
    let replyMarkup: unknown = undefined;

    if (message.buttons && message.buttons.length > 0) {
      replyMarkup = inlineKb(
        message.buttons.map((btn) => [{
          text: btn.title,
          callback_data: btn.id,
          style: (btn.id.includes("pay") || btn.id.includes("confirm"))
            ? "success" as const
            : (btn.id.includes("cancel") || btn.id.includes("reject"))
              ? "danger" as const
              : "primary" as const,
        }]),
      );
    } else if (message.listItems && message.listItems.length > 0) {
      replyMarkup = inlineKb(
        message.listItems.map((item) => [{
          text: `${item.title}${item.description ? ` — ${item.description}` : ""}`,
          callback_data: item.id,
          style: "primary" as const,
        }]),
      );
    }

    // Send photo if mediaUrl is present, otherwise send text
    if (message.mediaUrl) {
      const result = await tgSendPhoto(env, chatId, message.mediaUrl, message.body, {
        replyMarkup,
        protectContent: isPaymentRelated,
        showCaptionAboveMedia: true,
      });
      return {
        ok: result.ok,
        messageId: result.messageId ? String(result.messageId) : undefined,
        error: result.ok ? undefined : "Telegram photo send failed",
      };
    }

    // Wrap long policy/FAQ responses in expandable blockquote for cleaner UX
    let formattedBody = message.body;
    if (formattedBody.length > 500 && !isPaymentRelated) {
      const lines = formattedBody.split("\n");
      if (lines.length > 4) {
        const summary = lines.slice(0, 3).join("\n");
        const details = lines.slice(3).join("\n");
        formattedBody = `${summary}\n\n<blockquote expandable>${details}</blockquote>`;
      }
    }

    const result = await tgSend(env, chatId, formattedBody, {
      replyMarkup,
      parseMode: "HTML",
      protectContent: isPaymentRelated,
      disablePreview: true,
    });

    return {
      ok: result.ok,
      messageId: result.messageId ? String(result.messageId) : undefined,
      error: result.ok ? undefined : "Telegram send failed",
    };
  },
};

// ==========================================================================
// Bot Profile Setup (call once after deploy or on admin route)
// ==========================================================================

export async function setupTelegramBot(
  webhookUrl: string,
  env: Env,
): Promise<{ ok: boolean; results: Record<string, boolean> }> {
  const results: Record<string, boolean> = {};

  // 1. Register webhook
  const whRes = await fetch(tgApi(env, "setWebhook"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: env.TELEGRAM_BOT_TOKEN.split(":")[0],
      allowed_updates: ["message", "callback_query"],
      max_connections: 40,
    }),
  });
  const whResult = (await whRes.json()) as { ok: boolean };
  results.webhook = whResult.ok;

  // 2. Set bot commands — English (default)
  const cmdRes = await fetch(tgApi(env, "setMyCommands"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      commands: [
        { command: "start", description: "Start or connect to a business" },
        { command: "menu", description: "Quick actions for your business" },
        { command: "find", description: "Search for a business" },
        { command: "status", description: "View your current session" },
        { command: "switch", description: "Disconnect and switch business" },
        { command: "help", description: "How to use this bot" },
      ],
    }),
  });
  const cmdResult = (await cmdRes.json()) as { ok: boolean };
  results.commands = cmdResult.ok;

  // 2b. Set bot commands — Swahili (East African users)
  const cmdSwRes = await fetch(tgApi(env, "setMyCommands"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      commands: [
        { command: "start", description: "Anza au unganisha na biashara" },
        { command: "menu", description: "Vitendo vya haraka vya biashara yako" },
        { command: "find", description: "Tafuta biashara" },
        { command: "status", description: "Angalia hali ya sasa" },
        { command: "switch", description: "Ondoka na ubadilishe biashara" },
        { command: "help", description: "Jinsi ya kutumia boti hii" },
      ],
      language_code: "sw",
    }),
  });
  const cmdSwResult = (await cmdSwRes.json()) as { ok: boolean };
  results.commandsSwahili = cmdSwResult.ok;

  // 3. Set bot description — English (shown when user first opens the chat)
  const descRes = await fetch(tgApi(env, "setMyDescription"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      description:
        "Concierge connects you to hotels across East Africa. " +
        "Chat with an AI concierge — check availability, make bookings, " +
        "and pay via M-Pesa, all in one place.\n\n" +
        "Tap Start to begin.",
    }),
  });
  const descResult = (await descRes.json()) as { ok: boolean };
  results.description = descResult.ok;

  // 3b. Set bot description — Swahili
  const descSwRes = await fetch(tgApi(env, "setMyDescription"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      description:
        "Concierge inakuunganisha na biashara kote Afrika Mashariki. " +
        "Ongea na hoteli, kliniki, wenye nyumba na zaidi — weka nafasi, " +
        "uliza maswali, na lipa kupitia M-Pesa, yote mahali pamoja.\n\n" +
        "Bonyeza Start kuanza.",
      language_code: "sw",
    }),
  });
  const descSwResult = (await descSwRes.json()) as { ok: boolean };
  results.descriptionSwahili = descSwResult.ok;

  // 4. Set short description — English (shown on bot profile and shared links)
  const shortRes = await fetch(tgApi(env, "setMyShortDescription"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      short_description: "Chat with East African businesses — book, ask, and pay via M-Pesa.",
    }),
  });
  const shortResult = (await shortRes.json()) as { ok: boolean };
  results.shortDescription = shortResult.ok;

  // 4b. Set short description — Swahili
  const shortSwRes = await fetch(tgApi(env, "setMyShortDescription"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      short_description: "Ongea na biashara za Afrika Mashariki — weka nafasi, uliza, na lipa M-Pesa.",
      language_code: "sw",
    }),
  });
  const shortSwResult = (await shortSwRes.json()) as { ok: boolean };
  results.shortDescriptionSwahili = shortSwResult.ok;

  // 5. Set menu button to show commands
  const menuRes = await fetch(tgApi(env, "setChatMenuButton"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      menu_button: { type: "commands" },
    }),
  });
  const menuResult = (await menuRes.json()) as { ok: boolean };
  results.menuButton = menuResult.ok;

  const allOk = Object.values(results).every(Boolean);
  log("info", "Telegram bot setup", { ok: allOk, results });

  return { ok: allOk, results };
}

export async function getTelegramWebhookInfo(
  env: Env,
): Promise<Record<string, unknown>> {
  const res = await fetch(tgApi(env, "getWebhookInfo"));
  return (await res.json()) as Record<string, unknown>;
}

// Legacy export — now calls full setupTelegramBot
export const registerTelegramWebhook = async (
  webhookUrl: string,
  env: Env,
): Promise<{ ok: boolean; description?: string }> => {
  const result = await setupTelegramBot(webhookUrl, env);
  return { ok: result.ok, description: JSON.stringify(result.results) };
};
