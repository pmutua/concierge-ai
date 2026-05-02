import { useCallback, useEffect, useRef, useState } from "react";
import {
  Upload,
  Trash2,
  Plus,
  BookOpen,
  FileText,
  HelpCircle,
  Pencil,
  Table2,
  FileSpreadsheet,
  Database,
  Search,
  ChevronLeft,
  ChevronRight,
  Plug,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Clock,
  Globe,
  Loader2,
  FileUp,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { useToast } from "@/components/ui/toast";
import { api } from "@/api/client";
import { formatDate } from "@/lib/utils";
import type { FAQEntry, KBDocument, KBDocumentCategory, DomainType, KBConnector, ConnectorProvider, ProviderMeta, SyncFrequency } from "@/lib/types";

const PAGE_SIZE = 20;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXTENSIONS = [".pdf", ".csv", ".xlsx", ".txt", ".docx"];
const SEARCH_DEBOUNCE_MS = 400;

// ---------------------------------------------------------------------------
// Category metadata — drives the UI labels, icons, and examples
// ---------------------------------------------------------------------------
const categoryMeta: Record<
  KBDocumentCategory,
  { label: string; icon: React.FC<{ className?: string }>; hint: string }
> = {
  inventory: {
    label: "Inventory / Live Data",
    icon: Database,
    hint: "Rooms, vehicles, products — your assistant checks availability from this data",
  },
  catalog: {
    label: "Catalog / Price List",
    icon: FileSpreadsheet,
    hint: "Menus, service packages, pricing tables — used to quote prices",
  },
  reference: {
    label: "Reference Document",
    icon: FileText,
    hint: "Policies, guides, terms & conditions — general knowledge",
  },
  faq_source: {
    label: "FAQ Import (Spreadsheet)",
    icon: Table2,
    hint: "Bulk import Q&A pairs from a CSV or Excel file",
  },
  other: {
    label: "Other",
    icon: FileText,
    hint: "Any other document your assistant should know about",
  },
};

// Domain-specific KB field labels with explanations for the hint component
const DOMAIN_KB_FIELDS: Record<DomainType, { field: string; why: string }[]> = {
  hotel: [
    { field: "Room types & prices", why: "AI quotes guests accurately" },
    { field: "Check-in/out times", why: "Most-asked question — instant answers" },
    { field: "Cancellation policy", why: "Guests ask before booking" },
    { field: "Amenities list", why: "AI recommends rooms by features" },
    { field: "Deposit %", why: "AI collects correct M-Pesa amount" },
    { field: "Airport pickup info", why: "Upsell add-on service" },
    { field: "Paybill/Till number", why: "AI shows payment details" },
  ],
};

function DomainKBHint() {
  const tenant = useAuthStore((s) => s.tenant);
  const domainId = tenant?.domain;
  const fields = domainId ? DOMAIN_KB_FIELDS[domainId] : null;

  if (!fields) {
    return (
      <Card className="border-dashed">
        <CardContent className="pt-4 pb-3">
          <div className="flex items-start gap-2">
            <BookOpen className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
            <div>
              <p className="text-xs font-medium">How it works</p>
              <p className="text-xs text-muted-foreground mt-0.5">When a customer asks a question, your AI assistant searches these documents for the answer — so it always gives accurate, up-to-date info.</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-dashed border-primary/30 bg-primary/5">
      <CardContent className="pt-4 pb-3">
        <p className="text-xs font-medium text-foreground mb-1">📋 Recommended uploads for your {domainId!.replace("_", " ")} — your AI uses these to answer guests:</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 mt-2">
          {fields.map((f) => (
            <div key={f.field} className="flex items-center gap-1.5">
              <Badge variant="secondary" className="text-xs font-normal shrink-0">{f.field}</Badge>
              <span className="text-[11px] text-muted-foreground truncate">— {f.why}</span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground mt-2.5 italic">💡 Tip: Even a simple .txt with your policies lets the AI answer checkout, cancellation, and pricing questions 24/7.</p>
      </CardContent>
    </Card>
  );
}

export default function KnowledgeBase() {
  const tenant = useAuthStore((s) => s.tenant);
  const kbDocuments = useTenantStore((s) => s.kbDocuments);
  const setKBDocuments = useTenantStore((s) => s.setKBDocuments);
  const faqEntries = useTenantStore((s) => s.faqEntries);
  const setFAQEntries = useTenantStore((s) => s.setFAQEntries);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  // --- Documents state ---
  const [docSearch, setDocSearch] = useState("");
  const [debouncedDocSearch, setDebouncedDocSearch] = useState("");
  const [docCategoryFilter, setDocCategoryFilter] = useState<KBDocumentCategory | "all">("all");
  const [docCursor, setDocCursor] = useState<string | null>(null);
  const [docTotal, setDocTotal] = useState(0);
  const [docNextCursor, setDocNextCursor] = useState<string | null>(null);
  const [docCursorStack, setDocCursorStack] = useState<string[]>([]);
  const [uploadCategory, setUploadCategory] = useState<KBDocumentCategory>("reference");
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [loadingFaqs, setLoadingFaqs] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // --- FAQ state ---
  const [faqSearch, setFaqSearch] = useState("");
  const [debouncedFaqSearch, setDebouncedFaqSearch] = useState("");
  const [faqCursor, setFaqCursor] = useState<string | null>(null);
  const [faqTotal, setFaqTotal] = useState(0);
  const [faqNextCursor, setFaqNextCursor] = useState<string | null>(null);
  const [faqCursorStack, setFaqCursorStack] = useState<string[]>([]);

  const [faqDialogOpen, setFaqDialogOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState<FAQEntry | null>(null);
  const [faqQuestion, setFaqQuestion] = useState("");
  const [faqAnswer, setFaqAnswer] = useState("");
  const [saving, setSaving] = useState(false);

  // --- Search debounce ---
  useEffect(() => {
    const t = setTimeout(() => setDebouncedDocSearch(docSearch), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [docSearch]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedFaqSearch(faqSearch), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [faqSearch]);

  // --- Fetch helpers ---
  const fetchDocs = useCallback(
    async (cursor?: string | null) => {
      if (!tenant) return;
      setLoadingDocs(true);
      try {
        const r = await api.listKBDocuments(tenant.id, {
          category: docCategoryFilter !== "all" ? docCategoryFilter : undefined,
          search: debouncedDocSearch || undefined,
          cursor: cursor ?? undefined,
          limit: PAGE_SIZE,
        });
        setKBDocuments(r.items);
        setDocTotal(r.total);
        setDocNextCursor(r.cursor);
      } catch {
        toast("error", "Failed to load documents");
      } finally {
        setLoadingDocs(false);
      }
    },
    [tenant, docCategoryFilter, debouncedDocSearch, setKBDocuments, toast],
  );

  const fetchFaqs = useCallback(
    async (cursor?: string | null) => {
      if (!tenant) return;
      setLoadingFaqs(true);
      try {
        const r = await api.listFAQs(tenant.id, {
          search: debouncedFaqSearch || undefined,
          cursor: cursor ?? undefined,
          limit: PAGE_SIZE,
        });
        setFAQEntries(r.items);
        setFaqTotal(r.total);
        setFaqNextCursor(r.cursor);
      } catch {
        toast("error", "Failed to load FAQs");
      } finally {
        setLoadingFaqs(false);
      }
    },
    [tenant, debouncedFaqSearch, setFAQEntries, toast],
  );

  // Initial load + refetch on filter changes (resets to page 1)
  useEffect(() => {
    setDocCursor(null);
    setDocCursorStack([]);
    fetchDocs(null);
  }, [fetchDocs]);

  useEffect(() => {
    setFaqCursor(null);
    setFaqCursorStack([]);
    fetchFaqs(null);
  }, [fetchFaqs]);

  // --- Document actions ---
  const handleDeleteDoc = async (docId: string) => {
    if (!tenant) return;
    if (!confirm("Delete this document? It will be removed from your assistant's knowledge.")) return;
    setDeletingId(docId);
    try {
      await api.deleteKBDocument(tenant.id, docId);
      toast("success", "Document deleted");
      fetchDocs(docCursor);
    } catch {
      toast("error", "Failed to delete document");
    } finally {
      setDeletingId(null);
    }
  };

  // --- FAQ actions ---
  const openNewFaq = () => {
    setEditingFaq(null);
    setFaqQuestion("");
    setFaqAnswer("");
    setFaqDialogOpen(true);
  };

  const openEditFaq = (faq: FAQEntry) => {
    setEditingFaq(faq);
    setFaqQuestion(faq.question);
    setFaqAnswer(faq.answer);
    setFaqDialogOpen(true);
  };

  const handleSaveFaq = async () => {
    const q = faqQuestion.trim();
    const a = faqAnswer.trim();
    if (!tenant || !q || !a) return;
    setSaving(true);
    try {
      if (editingFaq) {
        await api.updateFAQ(tenant.id, editingFaq.id, { question: q, answer: a });
        toast("success", "FAQ updated");
      } else {
        await api.createFAQ(tenant.id, { question: q, answer: a });
        toast("success", "FAQ added");
      }
      fetchFaqs(faqCursor);
      setFaqDialogOpen(false);
    } catch {
      toast("error", "Failed to save FAQ");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFaq = async (faqId: string) => {
    if (!tenant) return;
    if (!confirm("Delete this FAQ? Your assistant will no longer use it.")) return;
    try {
      await api.deleteFAQ(tenant.id, faqId);
      toast("success", "FAQ deleted");
      fetchFaqs(faqCursor);
    } catch {
      toast("error", "Failed to delete FAQ");
    }
  };

  // --- Pagination helpers ---
  const goDocNext = () => {
    if (!docNextCursor) return;
    setDocCursorStack((s) => [...s, docCursor ?? ""]);
    setDocCursor(docNextCursor);
    fetchDocs(docNextCursor);
  };
  const goDocPrev = () => {
    const prev = docCursorStack[docCursorStack.length - 1] ?? null;
    setDocCursorStack((s) => s.slice(0, -1));
    setDocCursor(prev === "" ? null : prev);
    fetchDocs(prev === "" ? null : prev);
  };
  const goFaqNext = () => {
    if (!faqNextCursor) return;
    setFaqCursorStack((s) => [...s, faqCursor ?? ""]);
    setFaqCursor(faqNextCursor);
    fetchFaqs(faqNextCursor);
  };
  const goFaqPrev = () => {
    const prev = faqCursorStack[faqCursorStack.length - 1] ?? null;
    setFaqCursorStack((s) => s.slice(0, -1));
    setFaqCursor(prev === "" ? null : prev);
    fetchFaqs(prev === "" ? null : prev);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !tenant) return;
    await uploadFile(file);
    e.target.value = "";
  };

  const uploadFile = async (file: File) => {
    if (!tenant) return;

    // Client-side validation — fail fast before network request
    const ext = `.${file.name.split(".").pop()?.toLowerCase()}`;
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      toast("error", `Unsupported file type "${ext}". Allowed: PDF, CSV, XLSX, TXT, DOCX`);
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast("error", `File too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum 10 MB.`);
      return;
    }
    if (file.size === 0) {
      toast("error", "File is empty. Please select a file with content.");
      return;
    }

    setUploading(true);
    try {
      await api.uploadKBDocument(tenant.id, file, uploadCategory);
      toast("success", `"${file.name}" uploaded successfully`);
      fetchDocs(null);
    } catch {
      toast("error", "Upload failed. Check file type and size (max 10 MB).");
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) uploadFile(file); // validation happens inside uploadFile
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Knowledge Base</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Your AI assistant searches these documents every time a guest asks a question.
          The more you upload, the more accurately it can answer — without you lifting a finger.
        </p>
      </div>

      <Tabs defaultValue="documents">
        <TabsList>
          <TabsTrigger value="documents">
            <FileText className="h-4 w-4 mr-2" /> Documents &amp; Data
            {docTotal > 0 && <Badge variant="secondary" className="ml-2 text-xs">{docTotal}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="faqs">
            <HelpCircle className="h-4 w-4 mr-2" /> FAQs
            {faqTotal > 0 && <Badge variant="secondary" className="ml-2 text-xs">{faqTotal}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="connectors">
            <Plug className="h-4 w-4 mr-2" /> Connectors
          </TabsTrigger>
        </TabsList>

        {/* ---------------------------------------------------------------- */}
        {/* Documents & Data tab                                             */}
        {/* ---------------------------------------------------------------- */}
        <TabsContent value="documents" className="mt-4 space-y-4">
          {/* Upload area with drag-and-drop */}
          <Card>
            <CardContent className="pt-5 pb-5 space-y-3">
              <div
                className={`border-2 border-dashed rounded-lg p-5 text-center transition-colors ${
                  dragging
                    ? "border-primary bg-primary/5"
                    : "border-border bg-muted/30 hover:border-primary/50"
                }`}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
              >
                {uploading ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    <p className="text-sm text-muted-foreground">Uploading...</p>
                  </div>
                ) : (
                  <>
                    <FileUp className="h-7 w-7 mx-auto mb-2 text-muted-foreground" />
                    <p className="text-sm font-medium">
                      {dragging ? "Drop file here" : "Drag & drop or click to upload"}
                    </p>
                    <p className="text-xs text-muted-foreground mb-2">
                      PDF, CSV, Excel, TXT, DOCX — max 10 MB
                    </p>
                    <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                      <Upload className="h-3.5 w-3.5 mr-1.5" /> Choose File
                    </Button>
                  </>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.csv,.xlsx,.txt,.docx"
                  onChange={handleFileSelect}
                  className="hidden"
                  aria-label="Upload knowledge base document"
                />
              </div>

              {/* Category selector — inline with upload */}
              <div className="flex items-center gap-3">
                <Label className="text-xs whitespace-nowrap text-muted-foreground">File type:</Label>
                <Select
                  value={uploadCategory}
                  onValueChange={(v) => setUploadCategory(v as KBDocumentCategory)}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(categoryMeta) as KBDocumentCategory[]).map((cat) => {
                      const meta = categoryMeta[cat];
                      return (
                        <SelectItem key={cat} value={cat}>
                          <span className="flex items-center gap-2">
                            <meta.icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                            {meta.label}
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Domain-specific required KB fields hint */}
          <DomainKBHint />

          {/* Search + filter bar */}
          <div className="flex items-center gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search documents..."
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                className="pl-9"
                aria-label="Search knowledge base"
              />
            </div>
            <Select
              value={docCategoryFilter}
              onValueChange={(v) => setDocCategoryFilter(v as KBDocumentCategory | "all")}
            >
              <SelectTrigger className="w-44">
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {(Object.keys(categoryMeta) as KBDocumentCategory[]).map((cat) => (
                  <SelectItem key={cat} value={cat}>{categoryMeta[cat].label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Document list */}
          {loadingDocs && kbDocuments.length === 0 ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 rounded-md bg-muted animate-pulse" />
              ))}
            </div>
          ) : kbDocuments.length > 0 ? (
            <Card>
              <CardContent className="pt-4">
                <DocTable docs={kbDocuments} onDelete={handleDeleteDoc} deletingId={deletingId} />
                <Paginator
                  total={docTotal}
                  pageSize={PAGE_SIZE}
                  hasPrev={docCursorStack.length > 0}
                  hasNext={docNextCursor != null}
                  onPrev={goDocPrev}
                  onNext={goDocNext}
                />
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col items-center py-12 text-muted-foreground">
              <BookOpen className="h-10 w-10 mb-3 opacity-30" />
              <p className="text-sm font-medium">
                {docSearch || docCategoryFilter !== "all"
                  ? "No documents match your filters"
                  : "Your AI doesn't know about your business yet"}
              </p>
              {!(docSearch || docCategoryFilter !== "all") && (
                <div className="text-xs mt-2 text-center space-y-1">
                  <p>Start with any of these (even a simple text file works):</p>
                  <p className="font-medium">1️⃣ Room types & prices &nbsp; 2️⃣ Checkout & check-in times &nbsp; 3️⃣ Cancellation rules</p>
                  <p className="text-muted-foreground/70 mt-1">Once uploaded, guests get instant answers like: <em>"Checkout is 10 AM, late checkout KES 500/hr"</em></p>
                </div>
              )}
              {(docSearch || docCategoryFilter !== "all") && (
                <p className="text-xs mt-1">Try a different search or clear your category filter</p>
              )}
            </div>
          )}
        </TabsContent>

        {/* ---------------------------------------------------------------- */}
        {/* FAQs tab                                                         */}
        {/* ---------------------------------------------------------------- */}
        <TabsContent value="faqs" className="mt-4 space-y-4">
          <Card className="border-dashed border-blue-200 bg-blue-50/50 dark:border-blue-800 dark:bg-blue-950/30">
            <CardContent className="pt-3 pb-3">
              <p className="text-xs text-muted-foreground"><strong>⚡ FAQs are checked first</strong> — when a guest asks something, the AI looks here before searching documents. Add your most common questions for instant, accurate replies.</p>
            </CardContent>
          </Card>
          <div className="flex items-center gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search FAQs..."
                value={faqSearch}
                onChange={(e) => setFaqSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Button onClick={openNewFaq} size="sm">
              <Plus className="h-4 w-4 mr-1.5" /> Add FAQ
            </Button>
          </div>

          {loadingFaqs && faqEntries.length === 0 ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 rounded-md bg-muted animate-pulse" />
              ))}
            </div>
          ) : faqEntries.length > 0 ? (
            <>
              <div className="space-y-3">
                {faqEntries.map((faq) => (
                  <Card key={faq.id}>
                    <CardContent className="pt-4 pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm">{faq.question}</p>
                          <p className="text-sm text-muted-foreground mt-1">{faq.answer}</p>
                          <p className="text-xs text-muted-foreground mt-2">
                            Used {faq.usageCount} times
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditFaq(faq)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleDeleteFaq(faq.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <Paginator
                total={faqTotal}
                pageSize={PAGE_SIZE}
                hasPrev={faqCursorStack.length > 0}
                hasNext={faqNextCursor != null}
                onPrev={goFaqPrev}
                onNext={goFaqNext}
              />
            </>
          ) : (
            <Card>
              <CardContent className="flex flex-col items-center py-16 text-muted-foreground">
                <HelpCircle className="h-10 w-10 mb-3 opacity-40" />
                <p className="text-sm font-medium">
                  {faqSearch ? "No FAQs match your search" : "No FAQs yet — add your top 5 guest questions"}
                </p>
                {!faqSearch && (
                  <div className="text-xs mt-2 text-center space-y-1 max-w-sm">
                    <p>Popular hotel FAQs to start with:</p>
                    <p className="italic text-muted-foreground/80">"What time is checkout?" · "Is breakfast included?" · "Do you have parking?" · "Can I pay by M-Pesa?" · "Is there WiFi?"</p>
                    <p className="text-muted-foreground/60 mt-1">Or upload a CSV spreadsheet on the Documents tab to bulk-import Q&A pairs.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ---------------------------------------------------------------- */}
        {/* Connectors tab                                                   */}
        {/* ---------------------------------------------------------------- */}
        <TabsContent value="connectors" className="mt-4 space-y-4">
          <ConnectorsPanel tenantId={tenant?.id} />
        </TabsContent>
      </Tabs>
      <Dialog open={faqDialogOpen} onOpenChange={setFaqDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingFaq ? "Edit FAQ" : "Add FAQ"}</DialogTitle>
            <DialogDescription>
              {editingFaq ? "Update this FAQ entry" : "Add a question and answer pair"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="faq-q">Question</Label>
              <Input
                id="faq-q"
                placeholder="e.g., What time is checkout?"
                value={faqQuestion}
                onChange={(e) => setFaqQuestion(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="faq-a">Answer</Label>
              <textarea
                id="faq-a"
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-[100px] resize-y"
                placeholder="e.g., Checkout is at 10:00 AM. Late checkout can be arranged at KES 500/hr."
                value={faqAnswer}
                onChange={(e) => setFaqAnswer(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFaqDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveFaq} disabled={saving || !faqQuestion.trim() || !faqAnswer.trim()}>
              {saving ? "Saving..." : editingFaq ? "Update" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared doc table — shows category, rowCount for structured, chunks for text
// ---------------------------------------------------------------------------
function DocTable({
  docs,
  onDelete,
  deletingId,
}: {
  docs: KBDocument[];
  onDelete: (id: string) => void;
  deletingId: string | null;
}) {
  return (
    <div className="space-y-1">
      {/* Header — hidden on mobile */}
      <div className="hidden md:grid grid-cols-[1fr_100px_80px_90px_90px_40px] gap-3 px-3 py-2 text-xs font-medium text-muted-foreground border-b border-border">
        <span>Filename</span>
        <span>Category</span>
        <span>Type</span>
        <span>Status</span>
        <span>Uploaded</span>
        <span></span>
      </div>
      {docs.map((doc) => {
        const catLabel = categoryMeta[doc.category]?.label ?? doc.category;
        const isDeleting = deletingId === doc.id;
        return (
          <div
            key={doc.id}
            className={`md:grid md:grid-cols-[1fr_100px_80px_90px_90px_40px] gap-3 px-3 py-2.5 rounded-md hover:bg-muted/50 transition-colors items-center text-sm ${
              isDeleting ? "opacity-50" : ""
            }`}
          >
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground shrink-0 hidden md:block" />
              <span className="font-medium truncate">{doc.filename}</span>
            </div>
            <span className="text-xs text-muted-foreground truncate hidden md:block">{catLabel}</span>
            <span className="text-xs text-muted-foreground hidden md:block">{doc.mimeType?.split("/")[1] ?? "—"}</span>
            <Badge
              variant={
                doc.status === "indexed"
                  ? "success"
                  : doc.status === "processing"
                    ? "warning"
                    : "destructive"
              }
              className="text-xs w-fit"
            >
              {doc.status === "indexed"
                ? doc.rowCount != null
                  ? `${doc.rowCount} rows`
                  : doc.chunkCount > 0
                    ? `${doc.chunkCount} chunks`
                    : "indexed"
                : doc.status}
            </Badge>
            <span className="text-xs text-muted-foreground hidden md:block">{formatDate(doc.createdAt)}</span>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              disabled={isDeleting}
              onClick={() => onDelete(doc.id)}
            >
              {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            </Button>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Reusable cursor pagination bar
// ---------------------------------------------------------------------------
function Paginator({
  total,
  pageSize,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
}: {
  total: number;
  pageSize: number;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  if (total <= pageSize && !hasPrev) return null;
  return (
    <div className="flex items-center justify-between pt-3 text-xs text-muted-foreground">
      <span>{total} total</span>
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" className="h-7 w-7" disabled={!hasPrev} onClick={onPrev}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7" disabled={!hasNext} onClick={onNext}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Connectors Panel — pluggable third-party document sources
// ---------------------------------------------------------------------------

const PROVIDER_ICONS: Record<ConnectorProvider, React.FC<{ className?: string }>> = {
  google_docs: FileText,
  google_drive: Database,
  notion: BookOpen,
  dropbox: FileSpreadsheet,
  http: Globe,
  custom: Plug,
};

const STATUS_CONFIG: Record<string, { icon: React.FC<{ className?: string }>; color: string; label: string }> = {
  pending: { icon: Clock, color: "text-warning", label: "Pending" },
  active: { icon: CheckCircle2, color: "text-success", label: "Active" },
  syncing: { icon: RefreshCw, color: "text-info", label: "Syncing" },
  error: { icon: AlertCircle, color: "text-destructive", label: "Error" },
  disabled: { icon: Clock, color: "text-muted-foreground", label: "Disabled" },
};

function ConnectorsPanel({ tenantId }: { tenantId?: string }) {
  const [connectors, setConnectors] = useState<KBConnector[]>([]);
  const [providers, setProviders] = useState<Record<string, ProviderMeta>>({});
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<ConnectorProvider>("google_docs");
  const [connectorName, setConnectorName] = useState("");
  const [configValues, setConfigValues] = useState<Record<string, string>>({});
  const [syncFrequency, setSyncFrequency] = useState<SyncFrequency>("manual");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState<string | null>(null);
  const { toast } = useToast();

  const fetchConnectors = useCallback(async () => {
    if (!tenantId) return;
    try {
      const r = await api.listConnectors(tenantId);
      setConnectors(r.connectors);
      setProviders(r.providers);
    } catch {
      toast("error", "Failed to load connectors");
    }
  }, [tenantId, toast]);

  useEffect(() => {
    fetchConnectors();
  }, [fetchConnectors]);

  const handleCreate = async () => {
    if (!tenantId || !connectorName.trim()) return;
    setSaving(true);
    try {
      const config: Record<string, unknown> = {};
      const meta = providers[selectedProvider];
      for (const field of meta?.configFields ?? []) {
        const val = configValues[field.key];
        if (!val) continue;
        if (field.type === "textarea" && (field.key.endsWith("Ids") || field.key === "urls" || field.key === "pageIds")) {
          config[field.key] = val.split("\n").map((s) => s.trim()).filter(Boolean);
        } else if (field.type === "textarea" && field.key === "headers") {
          try { config[field.key] = JSON.parse(val); } catch { config[field.key] = val; }
        } else {
          config[field.key] = val;
        }
      }

      await api.createConnector(tenantId, {
        provider: selectedProvider,
        name: connectorName.trim(),
        config,
        syncFrequency,
      });
      toast("success", "Connector created");
      setDialogOpen(false);
      setConnectorName("");
      setConfigValues({});
      fetchConnectors();
    } catch {
      toast("error", "Failed to create connector");
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async (connectorId: string) => {
    if (!tenantId) return;
    setSyncing(connectorId);
    try {
      await api.syncConnector(tenantId, connectorId);
      toast("success", "Sync started");
      fetchConnectors();
    } catch {
      toast("error", "Sync failed");
    } finally {
      setSyncing(null);
    }
  };

  const handleDelete = async (connectorId: string) => {
    if (!tenantId) return;
    if (!confirm("Remove this connector? Synced documents will remain in your KB.")) return;
    try {
      await api.deleteConnector(tenantId, connectorId);
      toast("success", "Connector removed");
      fetchConnectors();
    } catch {
      toast("error", "Failed to remove connector");
    }
  };

  const handleToggle = async (connector: KBConnector) => {
    if (!tenantId) return;
    const newStatus = connector.status === "disabled" ? "pending" : "disabled";
    try {
      await api.updateConnector(tenantId, connector.id, { status: newStatus });
      fetchConnectors();
    } catch {
      toast("error", "Failed to update connector");
    }
  };

  const currentMeta = providers[selectedProvider];

  return (
    <>
      <Card className="border-dashed border-primary/30 bg-primary/5">
        <CardContent className="pt-4 pb-3">
          <div className="flex items-start gap-2">
            <Plug className="h-4 w-4 mt-0.5 text-primary shrink-0" />
            <div>
              <p className="text-xs font-medium">Connect third-party document sources</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Sync documents from Google Docs, Google Drive, Notion, Dropbox, or any URL.
                Your AI assistant will use the synced content as knowledge.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={() => setDialogOpen(true)}>
          <Plus className="h-4 w-4 mr-2" /> Add Connector
        </Button>
      </div>

      {connectors.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {connectors.map((c) => {
            const ProviderIcon = PROVIDER_ICONS[c.provider] ?? Plug;
            const statusCfg = STATUS_CONFIG[c.status] ?? STATUS_CONFIG.pending;
            const StatusIcon = statusCfg.icon;
            const providerLabel = providers[c.provider]?.label ?? c.provider;
            const isSyncing = syncing === c.id || c.status === "syncing";

            return (
              <Card key={c.id} className="hover:shadow-md transition-shadow">
                <CardContent className="pt-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ProviderIcon className="h-4 w-4 text-primary" />
                      <span className="font-medium text-sm">{c.name}</span>
                    </div>
                    <Badge variant="secondary" className="text-xs">{providerLabel}</Badge>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Status</span>
                    <span className={`flex items-center gap-1 ${statusCfg.color}`}>
                      <StatusIcon className="h-3.5 w-3.5" />
                      {statusCfg.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Documents</span>
                    <span>{c.documentCount}</span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Sync</span>
                    <span className="capitalize">{c.syncFrequency}</span>
                  </div>

                  {c.lastSyncAt && (
                    <p className="text-xs text-muted-foreground text-right">
                      Last sync: {formatDate(c.lastSyncAt)}
                    </p>
                  )}

                  {c.lastError && (
                    <div className="rounded bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
                      {c.lastError}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-border">
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-xs"
                        disabled={isSyncing}
                        onClick={() => handleSync(c.id)}
                      >
                        {isSyncing ? (
                          <><Loader2 className="h-3 w-3 mr-1 animate-spin" /> Syncing...</>
                        ) : (
                          <><RefreshCw className="h-3 w-3 mr-1" /> Sync Now</>
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs"
                        onClick={() => handleToggle(c)}
                      >
                        {c.status === "disabled" ? "Enable" : "Disable"}
                      </Button>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-xs text-destructive"
                      onClick={() => handleDelete(c.id)}
                    >
                      <Trash2 className="h-3 w-3 mr-1" /> Remove
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center py-16 text-muted-foreground">
            <Plug className="h-10 w-10 mb-3 opacity-30" />
            <p className="text-sm">No connectors configured</p>
            <p className="text-xs mt-1">
              Connect Google Docs, Notion, or any URL to sync documents automatically
            </p>
          </CardContent>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Connector</DialogTitle>
            <DialogDescription>
              Connect a third-party document source to your knowledge base
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Source</Label>
              <Select value={selectedProvider} onValueChange={(v) => { setSelectedProvider(v as ConnectorProvider); setConfigValues({}); }}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(providers).map(([key, meta]) => (
                    <SelectItem key={key} value={key}>
                      <span className="flex items-center gap-2">
                        {meta.label}
                        <span className="text-xs text-muted-foreground">— {meta.description}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="conn-name">Name</Label>
              <Input
                id="conn-name"
                placeholder={`My ${providers[selectedProvider]?.label ?? "Connector"}`}
                value={connectorName}
                onChange={(e) => setConnectorName(e.target.value)}
              />
            </div>

            {currentMeta?.configFields.map((field) => (
              <div key={field.key} className="space-y-2">
                <Label htmlFor={`cfg-${field.key}`}>
                  {field.label}
                  {field.required && <span className="text-destructive ml-0.5">*</span>}
                </Label>
                {field.type === "textarea" ? (
                  <textarea
                    id={`cfg-${field.key}`}
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-[80px] resize-y"
                    placeholder={field.placeholder}
                    value={configValues[field.key] ?? ""}
                    onChange={(e) => setConfigValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  />
                ) : field.type === "select" ? (
                  <Select
                    value={configValues[field.key] ?? ""}
                    onValueChange={(v) => setConfigValues((prev) => ({ ...prev, [field.key]: v }))}
                  >
                    <SelectTrigger id={`cfg-${field.key}`}>
                      <SelectValue placeholder="Select..." />
                    </SelectTrigger>
                    <SelectContent>
                      {field.options?.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id={`cfg-${field.key}`}
                    type={field.type === "password" ? "password" : field.type === "url" ? "url" : "text"}
                    placeholder={field.placeholder}
                    value={configValues[field.key] ?? ""}
                    onChange={(e) => setConfigValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  />
                )}
                {field.helpText && (
                  <p className="text-xs text-muted-foreground">{field.helpText}</p>
                )}
              </div>
            ))}

            <div className="space-y-2">
              <Label>Sync Frequency</Label>
              <Select value={syncFrequency} onValueChange={(v) => setSyncFrequency(v as SyncFrequency)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Manual only</SelectItem>
                  <SelectItem value="hourly">Every hour</SelectItem>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={saving || !connectorName.trim()}>
              {saving ? "Creating..." : "Add Connector"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
