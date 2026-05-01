// =============================================================================
// Hotel Demo — Public-facing booking page for a sample hotel tenant
// =============================================================================
// Showcases what a guest sees when visiting a hotel powered by Concierge AI.
// Features: hero with hotel branding, room cards, amenities, embedded AI chat.
// Tenant slug: "demo" — connects to POST /api/chat/demo
// =============================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Send,
  Bot,
  Star,
  Wifi,
  Coffee,
  Car,
  MapPin,
  Phone,
  Clock,
  Users,
  BedDouble,
  Sparkles,
  MessageSquare,
  X,
  ChevronRight,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Demo hotel data (Nairobi Westlands boutique hotel)
// ---------------------------------------------------------------------------

const HOTEL = {
  name: "Savanna Suites Westlands",
  tagline: "Boutique comfort in the heart of Nairobi",
  location: "Westlands, Nairobi",
  phone: "+254 700 000 000",
  checkIn: "2:00 PM",
  checkOut: "10:00 AM",
  rating: 4.6,
  reviewCount: 238,
};

const ROOMS = [
  {
    id: "standard",
    name: "Standard Single",
    price: 4500,
    image: "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=400&h=250&fit=crop",
    beds: "1 Queen Bed",
    guests: 2,
    features: ["Free Wi-Fi", "Air conditioning", "Work desk"],
  },
  {
    id: "deluxe",
    name: "Deluxe Double",
    price: 8500,
    image: "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=400&h=250&fit=crop",
    beds: "1 King Bed",
    guests: 2,
    features: ["Free Wi-Fi", "Balcony", "Mini bar", "City view"],
  },
  {
    id: "suite",
    name: "Executive Suite",
    price: 15000,
    image: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=400&h=250&fit=crop",
    beds: "1 King + Lounge",
    guests: 4,
    features: ["Free Wi-Fi", "Living area", "Jacuzzi", "Airport shuttle"],
  },
];

const AMENITIES = [
  { icon: Wifi, label: "Free Wi-Fi" },
  { icon: Coffee, label: "Breakfast 6-10 AM" },
  { icon: Car, label: "Airport Shuttle" },
  { icon: Clock, label: "24h Room Service" },
];

// ---------------------------------------------------------------------------
// Chat message types
// ---------------------------------------------------------------------------

interface ChatMessage {
  id: string;
  role: "guest" | "agent";
  text: string;
  timestamp: number;
}

// ---------------------------------------------------------------------------
// Inline Chat Panel (full-width, not floating)
// ---------------------------------------------------------------------------

function ChatPanel() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "agent",
      text: `Karibu! 👋 I'm the booking assistant for ${HOTEL.name}. Ask me about room availability, prices, or I can help you book directly. Payment via M-Pesa — no login needed!`,
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  const sendMessage = useCallback(async () => {
    const text = input.trim();
    if (!text || sending) return;

    const guestMsg: ChatMessage = { id: `g_${Date.now()}`, role: "guest", text, timestamp: Date.now() };
    setMessages((prev) => [...prev, guestMsg]);
    setInput("");
    setSending(true);

    try {
      const baseUrl = import.meta.env.VITE_API_URL ?? "";
      const res = await fetch(`${baseUrl}/api/chat/demo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, sessionId }),
      });
      const data = (await res.json()) as { reply?: string; sessionId?: string };
      if (data.sessionId) setSessionId(data.sessionId);
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: "agent", text: data.reply ?? "Could you rephrase that?", timestamp: Date.now() },
      ]);
    } catch {
      const fallbacks = [
        "Tuko na rooms available! Standard Single at KES 4,500 and Deluxe Double at KES 8,500. Ungependa kubook?",
        "To book, just share your phone number and I'll send an M-Pesa STK push. Ni rahisi sana!",
        "Checkout ni 10 AM. Late checkout hadi 2 PM inapatikana kwa KES 1,500 extra.",
      ];
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: "agent", text: fallbacks[Math.floor(Math.random() * fallbacks.length)], timestamp: Date.now() },
      ]);
    } finally {
      setSending(false);
    }
  }, [input, sending, sessionId]);

  return (
    <div className="flex flex-col rounded-2xl border border-border bg-card shadow-lg overflow-hidden h-[26rem]">
      {/* Header */}
      <div className="flex items-center gap-2 bg-emerald-700 px-4 py-3">
        <Bot className="h-5 w-5 text-white" />
        <span className="text-sm font-semibold text-white">Booking Assistant</span>
        <span className="inline-flex h-2 w-2 rounded-full bg-green-300 animate-pulse" />
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === "guest" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed ${
                msg.role === "guest"
                  ? "bg-emerald-600 text-white rounded-br-sm"
                  : "bg-muted text-foreground rounded-bl-sm"
              }`}
            >
              {msg.text}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            <div className="bg-muted rounded-xl px-3 py-2 rounded-bl-sm">
              <div className="flex gap-1">
                <span className="h-2 w-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="h-2 w-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="h-2 w-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          </div>
        )}
        {/* Suggestion chips for new conversations */}
        {messages.length === 1 && !sending && (
          <div className="flex flex-wrap gap-1.5 pt-2">
            {["What rooms are available?", "Room prices?", "Is breakfast included?"].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => { setInput(q); }}
                className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:border-emerald-300 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Input */}
      <div className="border-t border-border px-3 py-2.5">
        <form onSubmit={(e) => { e.preventDefault(); sendMessage(); }} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Niaje, mko na room ya usiku moja?"
            aria-label="Message to booking assistant"
            className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500 placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            aria-label="Send message"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white disabled:opacity-50 hover:bg-emerald-700 transition-colors"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
        <p className="text-[10px] text-muted-foreground/60 mt-1.5 text-center">
          Pay via M-Pesa • No sign-up required • Powered by Concierge AI
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Floating Chat Bubble (mobile-friendly alternative)
// ---------------------------------------------------------------------------

function FloatingChat() {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xl hover:scale-105 transition-transform md:hidden"
        aria-label="Chat with us"
      >
        <MessageSquare className="h-6 w-6" />
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 md:hidden">
      <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
      <div className="relative w-full max-w-md">
        <button onClick={() => setOpen(false)} aria-label="Close chat" className="absolute -top-10 right-2 text-white">
          <X className="h-6 w-6" />
        </button>
        <ChatPanel />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Demo Page
// ---------------------------------------------------------------------------

export default function HotelDemo() {
  return (
    <div className="min-h-screen bg-background">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-sm">
              SS
            </div>
            <span className="font-semibold text-lg">{HOTEL.name}</span>
          </div>
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <span className="hidden sm:flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" /> {HOTEL.location}
            </span>
            <span className="hidden sm:flex items-center gap-1">
              <Phone className="h-3.5 w-3.5" /> {HOTEL.phone}
            </span>
            <Link
              to="/"
              className="text-xs text-emerald-600 hover:underline flex items-center gap-1"
            >
              Powered by Concierge AI <ChevronRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-900 via-emerald-800 to-emerald-950 text-white">
        <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&h=400&fit=crop')] opacity-20 bg-cover bg-center" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:py-24">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 mb-4">
              <div className="flex">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className={`h-4 w-4 ${i < Math.floor(HOTEL.rating) ? "fill-yellow-400 text-yellow-400" : "text-white/30"}`} />
                ))}
              </div>
              <span className="text-sm text-white/80">{HOTEL.rating} ({HOTEL.reviewCount} reviews)</span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight mb-3">{HOTEL.name}</h1>
            <p className="text-lg text-white/80 mb-6">{HOTEL.tagline}</p>
            <div className="flex flex-wrap gap-4 text-sm text-white/70">
              <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" /> Check-in: {HOTEL.checkIn}</span>
              <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" /> Check-out: {HOTEL.checkOut}</span>
              <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" /> {HOTEL.location}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Amenities strip */}
      <section className="border-b border-border bg-muted/30">
        <div className="mx-auto max-w-7xl px-4 py-4">
          <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10">
            {AMENITIES.map((a) => (
              <div key={a.label} className="flex items-center gap-2 text-sm text-muted-foreground">
                <a.icon className="h-4 w-4 text-emerald-600" />
                <span>{a.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main content: Rooms + Chat */}
      <section className="mx-auto max-w-7xl px-4 py-10">
        <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
          {/* Room cards */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Available Rooms</h2>
              <span className="text-xs text-muted-foreground">Prices per night (KES)</span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {ROOMS.map((room) => (
                <div key={room.id} className="group rounded-xl border border-border bg-card overflow-hidden hover:shadow-md transition-shadow">
                  <div className="aspect-[16/10] overflow-hidden bg-muted">
                    <img
                      src={room.image}
                      alt={room.name}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between">
                      <h3 className="font-semibold">{room.name}</h3>
                      <span className="text-lg font-bold text-emerald-600">KES {room.price.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><BedDouble className="h-3.5 w-3.5" />{room.beds}</span>
                      <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{room.guests} guests</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {room.features.map((f) => (
                        <span key={f} className="rounded-full bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-400">
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* CTA */}
            <div className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 p-6 text-center">
              <Sparkles className="mx-auto h-6 w-6 text-emerald-600 mb-2" />
              <p className="text-sm font-medium">Book instantly via the chat assistant</p>
              <p className="text-xs text-muted-foreground mt-1">
                Just type your dates and phone number — M-Pesa STK push in seconds, hakuna signup!
              </p>
            </div>
          </div>

          {/* Chat panel (desktop) */}
          <div className="hidden md:block sticky top-20 self-start">
            <ChatPanel />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-muted/30 px-4 py-6">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>&copy; 2026 {HOTEL.name}. All rights reserved.</span>
          <Link to="/" className="text-emerald-600 hover:underline flex items-center gap-1">
            Get Concierge AI for your hotel <ChevronRight className="h-3 w-3" />
          </Link>
        </div>
      </footer>

      {/* Mobile floating chat */}
      <FloatingChat />
    </div>
  );
}
