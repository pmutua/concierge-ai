import { useEffect, useState, useRef } from "react";
import { MessageSquare, Phone, Search, Send, Bot, User, Loader2, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ListSkeleton, ChatSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { api } from "@/api/client";
import { formatDate, cn } from "@/lib/utils";
import type { Conversation, Message } from "@/lib/types";

export default function Conversations() {
  const tenant = useAuthStore((s) => s.tenant);
  const conversations = useTenantStore((s) => s.conversations);
  const setConversations = useTenantStore((s) => s.setConversations);
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedConvo, setSelectedConvo] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!tenant) return;
    setLoadingList(true);
    const params = statusFilter !== "all" ? { status: statusFilter } : undefined;
    api.listConversations(tenant.id, params)
      .then((r) => setConversations(r.items))
      .catch(() => toast("error", "Failed to load conversations"))
      .finally(() => setLoadingList(false));
  }, [tenant, statusFilter, setConversations, toast]);

  // Auto-scroll when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSelectConvo = async (convo: Conversation) => {
    if (!tenant) return;
    setSelectedConvo(convo);
    setLoadingMessages(true);
    try {
      const r = await api.getConversation(tenant.id, convo.id);
      setMessages(r.messages);
    } catch {
      toast("error", "Failed to load messages");
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleSendReply = async () => {
    if (!tenant || !selectedConvo || !replyText.trim() || sending) return;
    setSending(true);

    // Build tenant slug for the chat API
    const slug = tenant.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : "/api"}/chat/${encodeURIComponent(slug)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: replyText.trim(),
            sessionId: null,
            visitorName: "Admin",
          }),
        },
      );
      const data = await res.json() as { reply?: string };

      // Optimistic append — owner message + AI response
      const now = new Date().toISOString();
      const ownerMsg: Message = {
        id: `temp_${Date.now()}`,
        conversationId: selectedConvo.id,
        role: "owner",
        content: replyText.trim(),
        createdAt: now,
      };
      const aiMsg: Message = {
        id: `temp_ai_${Date.now()}`,
        conversationId: selectedConvo.id,
        role: "assistant",
        content: data.reply ?? "No response",
        createdAt: now,
      };
      setMessages((prev) => [...prev, ownerMsg, aiMsg]);
      setReplyText("");
      toast("success", "Reply sent via AI assistant");
    } catch {
      toast("error", "Failed to send reply");
    } finally {
      setSending(false);
    }
  };

  const filtered = (conversations ?? []).filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (c.customerName ?? "").toLowerCase().includes(q) ||
      c.customerPhone.includes(q) ||
      c.lastMessage.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Conversations</h2>
        <p className="text-sm text-muted-foreground mt-1">
          {conversations.length} total conversations
        </p>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, phone, or message..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-36">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="resolved">Resolved</SelectItem>
            <SelectItem value="escalated">Escalated</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Conversation list */}
        <div className="lg:col-span-1 space-y-2 max-h-[600px] overflow-y-auto scrollbar-thin">
          {loadingList ? (
            <ListSkeleton rows={6} />
          ) : (
            <>
              {filtered.map((convo) => (
                <button
                  key={convo.id}
                  type="button"
                  onClick={() => handleSelectConvo(convo)}
                  className={cn(
                    "w-full text-left rounded-lg border p-3 transition-colors hover:bg-muted/50",
                    selectedConvo?.id === convo.id
                      ? "border-primary bg-primary/5"
                      : "border-border",
                  )}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-medium text-sm truncate">
                      {convo.customerName ?? convo.customerPhone}
                    </span>
                    <Badge
                      variant={
                        convo.status === "active" ? "success" : convo.status === "escalated" ? "destructive" : "secondary"
                      }
                      className="text-xs capitalize"
                    >
                      {convo.status}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline" className="text-[10px] capitalize">{convo.channel}</Badge>
                    <span>{convo.messageCount} msgs</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 truncate">{convo.lastMessage}</p>
                  <p className="text-[10px] text-muted-foreground mt-1">{formatDate(convo.updatedAt)}</p>
                </button>
              ))}
              {filtered.length === 0 && (
                <div className="flex flex-col items-center py-12 text-muted-foreground">
                  <MessageSquare className="h-8 w-8 mb-2 opacity-30" />
                  <p className="text-sm">No conversations found</p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Message detail + reply */}
        <Card className="lg:col-span-2 flex flex-col">
          <CardHeader className="pb-3 shrink-0">
            <CardTitle className="text-base flex items-center gap-2">
              {selectedConvo ? (
                <>
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  {selectedConvo.customerName ?? selectedConvo.customerPhone}
                  <Badge variant="outline" className="text-xs capitalize ml-2">{selectedConvo.channel}</Badge>
                  {selectedConvo.status === "escalated" && (
                    <Badge variant="destructive" className="text-xs ml-1">
                      <AlertTriangle className="h-3 w-3 mr-1" /> Escalated
                    </Badge>
                  )}
                </>
              ) : (
                "Select a conversation"
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col min-h-0">
            {selectedConvo ? (
              <>
                {/* Messages */}
                <div className="flex-1 overflow-y-auto space-y-3 max-h-[400px] scrollbar-thin">
                  {loadingMessages ? (
                    <ChatSkeleton />
                  ) : (
                    <>
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={cn(
                            "flex gap-2",
                            msg.role === "customer" ? "justify-start" : "justify-end",
                          )}
                        >
                          {msg.role === "customer" && (
                            <div className="flex items-center justify-center h-7 w-7 rounded-full bg-muted shrink-0 mt-0.5">
                              <User className="h-3.5 w-3.5 text-muted-foreground" />
                            </div>
                          )}
                          <div
                            className={cn(
                              "max-w-[75%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed",
                              msg.role === "customer"
                                ? "bg-muted rounded-bl-md"
                                : msg.role === "assistant"
                                  ? "bg-primary/10 rounded-br-md"
                                  : "bg-warning/10 rounded-br-md",
                            )}
                          >
                            <p className="text-[10px] font-medium text-muted-foreground mb-0.5 capitalize flex items-center gap-1">
                              {msg.role === "assistant" && <Bot className="h-3 w-3" />}
                              {msg.role}
                            </p>
                            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                            <p className="text-[10px] text-muted-foreground mt-1">{formatDate(msg.createdAt)}</p>
                          </div>
                          {msg.role !== "customer" && (
                            <div className="flex items-center justify-center h-7 w-7 rounded-full bg-primary/10 shrink-0 mt-0.5">
                              <Bot className="h-3.5 w-3.5 text-primary" />
                            </div>
                          )}
                        </div>
                      ))}
                      {messages.length === 0 && (
                        <p className="text-sm text-muted-foreground text-center py-8">No messages</p>
                      )}
                    </>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Reply composer */}
                <div className="border-t border-border pt-3 mt-3 shrink-0">
                  <p className="text-[10px] text-muted-foreground mb-2 flex items-center gap-1">
                    <Bot className="h-3 w-3" /> Test how your AI assistant responds to messages
                  </p>
                  <form
                    onSubmit={(e) => { e.preventDefault(); handleSendReply(); }}
                    className="flex items-center gap-2"
                  >
                    <Input
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Type a test message..."
                      disabled={sending}
                      maxLength={2000}
                      className="flex-1"
                      aria-label="Test message"
                    />
                    <Button
                      type="submit"
                      size="icon"
                      disabled={!replyText.trim() || sending}
                      aria-label="Send message"
                    >
                      {sending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                    </Button>
                  </form>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    {replyText.length > 0 ? `${replyText.length}/2,000 · ` : ""}Responses are generated by your AI assistant
                  </p>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center py-16 text-muted-foreground">
                <MessageSquare className="h-10 w-10 mb-3 opacity-30" />
                <p className="text-sm">Select a conversation to view messages</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
