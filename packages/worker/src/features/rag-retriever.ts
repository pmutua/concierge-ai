// =============================================================================
// Concierge AI — RAG Retriever
// =============================================================================
// Retrieves tenant knowledge base (FAQs + KB documents from R2) and builds
// context snippets for injection into AI conversation prompts.
// =============================================================================

import type { Env } from "../shared/types";
import { log } from "../shared/utils";

export interface RAGContext {
  faqSnippets: string[];
  kbSnippets: string[];
  totalTokensEstimate: number;
}

const MAX_FAQ_RESULTS = 5;
const MAX_KB_DOCS = 3;
const MAX_KB_CONTENT_CHARS = 2000; // per document
const MAX_TOTAL_CONTEXT_CHARS = 6000;

/**
 * Retrieve relevant knowledge for a tenant's AI conversation.
 * 1. Exact/fuzzy FAQ match by keyword overlap
 * 2. KB documents from R2 (text-based: .txt, .md, .csv)
 */
export async function retrieveRAGContext(
  tenantId: string,
  userMessage: string,
  env: Env,
): Promise<RAGContext> {
  const context: RAGContext = { faqSnippets: [], kbSnippets: [], totalTokensEstimate: 0 };

  try {
    const [faqResults, kbResults] = await Promise.all([
      searchFAQs(tenantId, userMessage, env),
      searchKBDocuments(tenantId, userMessage, env),
    ]);

    context.faqSnippets = faqResults;
    context.kbSnippets = kbResults;
    context.totalTokensEstimate = Math.ceil(
      [...faqResults, ...kbResults].join("").length / 4,
    );
  } catch (err) {
    log("error", "RAG retrieval failed", {
      tenantId,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  return context;
}

/**
 * Search FAQ entries by keyword overlap scoring.
 */
async function searchFAQs(
  tenantId: string,
  query: string,
  env: Env,
): Promise<string[]> {
  const rows = await env.PLATFORM_DB.prepare(
    `SELECT id, question, answer FROM faq_entries
     WHERE tenant_id = ?
     ORDER BY usage_count DESC
     LIMIT 20`,
  )
    .bind(tenantId)
    .all<{ id: string; question: string; answer: string }>();

  if (!rows.results?.length) return [];

  const queryWords = normalizeWords(query);

  // Score each FAQ by keyword overlap
  const scored = rows.results
    .map((faq) => {
      const faqWords = normalizeWords(faq.question);
      const overlap = queryWords.filter((w) => faqWords.includes(w)).length;
      const score = queryWords.length > 0 ? overlap / queryWords.length : 0;
      return { ...faq, score };
    })
    .filter((f) => f.score > 0.15)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_FAQ_RESULTS);

  if (scored.length === 0) return [];

  // Bump usage_count for matched FAQs
  const matchedIds = scored.map((f) => f.id);
  if (matchedIds.length > 0) {
    void env.PLATFORM_DB.prepare(
      `UPDATE faq_entries SET usage_count = usage_count + 1
       WHERE id IN (${matchedIds.map(() => "?").join(",")})`,
    )
      .bind(...matchedIds)
      .run()
      .catch((err) => log("warn", "Failed to bump FAQ usage_count", { error: String(err) }));
  }

  return scored.map((f) => `Q: ${f.question}\nA: ${f.answer}`);
}

/**
 * Search KB documents stored in R2. Only reads text-based files.
 */
async function searchKBDocuments(
  tenantId: string,
  query: string,
  env: Env,
): Promise<string[]> {
  const docs = await env.PLATFORM_DB.prepare(
    `SELECT id, filename, r2_key, mime_type, category FROM kb_documents
     WHERE tenant_id = ? AND status = 'indexed'
     ORDER BY created_at DESC
     LIMIT 10`,
  )
    .bind(tenantId)
    .all<{ id: string; filename: string; r2_key: string; mime_type: string; category: string }>();

  if (!docs.results?.length) return [];

  const textMimeTypes = [
    "text/plain",
    "text/markdown",
    "text/csv",
    "application/json",
  ];

  const textDocs = docs.results.filter(
    (d) =>
      textMimeTypes.includes(d.mime_type) ||
      d.filename.endsWith(".txt") ||
      d.filename.endsWith(".md") ||
      d.filename.endsWith(".csv"),
  );

  if (textDocs.length === 0) return [];

  const queryWords = normalizeWords(query);
  const snippets: { text: string; score: number }[] = [];
  let totalChars = 0;

  for (const doc of textDocs.slice(0, MAX_KB_DOCS + 2)) {
    if (totalChars >= MAX_TOTAL_CONTEXT_CHARS) break;

    try {
      const obj = await env.PLATFORM_R2.get(doc.r2_key);
      if (!obj) continue;

      let content = await obj.text();
      if (content.length > MAX_KB_CONTENT_CHARS) {
        // Extract the most relevant section by finding paragraphs with keyword overlap
        content = extractRelevantSection(content, queryWords);
      }

      const contentWords = normalizeWords(content);
      const overlap = queryWords.filter((w) => contentWords.includes(w)).length;
      const score = queryWords.length > 0 ? overlap / queryWords.length : 0;

      if (score > 0.1 || textDocs.length <= 2) {
        const trimmed = content.slice(0, MAX_KB_CONTENT_CHARS);
        snippets.push({ text: `[${doc.filename}]\n${trimmed}`, score });
        totalChars += trimmed.length;
      }
    } catch (err) {
      log("warn", "Failed to read KB document from R2", {
        docId: doc.id,
        r2Key: doc.r2_key,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return snippets
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_KB_DOCS)
    .map((s) => s.text);
}

/**
 * Extract the most relevant section from a long document.
 */
function extractRelevantSection(content: string, queryWords: string[]): string {
  const paragraphs = content.split(/\n\n+/).filter((p) => p.trim().length > 20);
  if (paragraphs.length === 0) return content.slice(0, MAX_KB_CONTENT_CHARS);

  const scored = paragraphs.map((p) => {
    const words = normalizeWords(p);
    const overlap = queryWords.filter((w) => words.includes(w)).length;
    return { text: p, score: overlap };
  });

  scored.sort((a, b) => b.score - a.score);

  let result = "";
  for (const p of scored) {
    if (result.length + p.text.length > MAX_KB_CONTENT_CHARS) break;
    result += p.text + "\n\n";
  }

  return result.trim() || content.slice(0, MAX_KB_CONTENT_CHARS);
}

/**
 * Build a RAG context block for injection into AI system prompt.
 */
export function formatRAGForPrompt(rag: RAGContext): string {
  const parts: string[] = [];

  if (rag.faqSnippets.length > 0) {
    parts.push(
      "=== Business FAQs ===\n" + rag.faqSnippets.join("\n\n"),
    );
  }

  if (rag.kbSnippets.length > 0) {
    parts.push(
      "=== Knowledge Base ===\n" + rag.kbSnippets.join("\n\n"),
    );
  }

  if (parts.length === 0) return "";

  return (
    "\n\nUse the following business knowledge to answer the customer's question. " +
    "If the answer is in the knowledge base, use it directly. " +
    "If not, respond based on your general knowledge of the business domain.\n\n" +
    parts.join("\n\n")
  );
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
}
