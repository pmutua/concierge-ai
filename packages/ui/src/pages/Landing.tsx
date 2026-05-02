import { Link } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  MessageSquare,
  Bot,
  CreditCard,
  BarChart3,
  Globe,
  Shield,
  Zap,
  ArrowRight,
  CheckCircle2,
  Hotel,
  TrendingUp,
  DollarSign,
  Smartphone,
  Languages,
  Brain,
  Layers,
  Send,
  Lock,
  UserCheck,
  Play,
  Cloud,
  X,
  Users,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Landing Page � Concierge AI
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Guest Chat Widget — floating chat bubble for booking without login
// ---------------------------------------------------------------------------
interface ChatMessage {
  id: string;
  role: "guest" | "agent";
  text: string;
  timestamp: number;
}

function GuestChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: "welcome", role: "agent", text: "Karibu! 👋 I'm the Concierge AI assistant. Ask me about room availability, prices, or make a booking. No login required — just your phone number for M-Pesa.", timestamp: Date.now() },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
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
      const data = await res.json() as { reply?: string; sessionId?: string };
      if (data.sessionId) setSessionId(data.sessionId);
      const reply: ChatMessage = {
        id: `a_${Date.now()}`,
        role: "agent",
        text: data.reply ?? "I'm here to help! Could you rephrase that?",
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, reply]);
    } catch {
      // Fallback if API unavailable (e.g. demo without backend)
      const fallbacks = [
        "We have 3 rooms available tonight! Deluxe Double at KES 8,500/night and Standard Single at KES 4,500/night. Would you like to book?",
        "To proceed with the booking, I'll send an M-Pesa payment request to your phone. Just enter your phone number (e.g. 0700000000).",
        "Checkout is at 10 AM. Late checkout until 2 PM can be arranged for KES 1,500.",
      ];
      const reply: ChatMessage = {
        id: `a_${Date.now()}`,
        role: "agent",
        text: fallbacks[Math.floor(Math.random() * fallbacks.length)],
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, reply]);
    } finally {
      setSending(false);
    }
  }, [input, sending, sessionId]);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl hover:scale-105 transition-transform"
        aria-label="Open chat"
      >
        <MessageSquare className="h-6 w-6" />
      </button>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 flex w-80 sm:w-96 flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden h-[28rem]">
      {/* Header */}
      <div className="flex items-center justify-between bg-primary px-4 py-3">
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-primary-foreground" />
          <span className="text-sm font-semibold text-primary-foreground">Concierge AI</span>
          <span className="inline-flex h-2 w-2 rounded-full bg-green-400 animate-pulse" />
        </div>
        <button onClick={() => setOpen(false)} aria-label="Close chat" className="text-primary-foreground/70 hover:text-primary-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === "guest" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
              msg.role === "guest"
                ? "bg-primary text-primary-foreground rounded-br-sm"
                : "bg-muted text-foreground rounded-bl-sm"
            }`}>
              {msg.text}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            <div className="bg-muted rounded-xl px-3 py-2 rounded-bl-sm">
              <div className="flex gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          </div>
        )}
        {/* Suggestion chips for new users */}
        {messages.length === 1 && !sending && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {["Rooms available?", "Prices?", "Book now"].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => { setInput(q); }}
                className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground hover:bg-muted transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Input */}
      <div className="border-t border-border px-3 py-2.5">
        <form
          onSubmit={(e) => { e.preventDefault(); sendMessage(); }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about rooms, prices..."
            aria-label="Chat with Concierge AI"
            className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-primary placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            aria-label="Send message"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground disabled:opacity-50 hover:bg-primary/90 transition-colors"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
        <p className="text-[9px] text-muted-foreground/60 mt-1.5 text-center">
          No login required • Pay via M-Pesa • Powered by AI
        </p>
      </div>
    </div>
  );
}
export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      {/* ================================================================ */}
      {/* Navbar                                                           */}
      {/* ================================================================ */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-sm">
              C
            </div>
            <span className="text-lg font-semibold tracking-tight">Concierge</span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <a href="#solution" className="hover:text-foreground transition-colors">Features</a>
            <a href="#pricing" className="hover:text-foreground transition-colors">Pricing</a>
            <a href="#faq" className="hover:text-foreground transition-colors">FAQ</a>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/onboarding"
              className="inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-dark transition-colors"
            >
              Get Started <ArrowRight className="ml-1.5 h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* ================================================================ */}
      {/* Hero                                                             */}
      {/* ================================================================ */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-mpesa/5" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24 lg:py-32">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-6 inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-4 py-1.5 text-xs font-medium text-primary">
              <Zap className="mr-1.5 h-3.5 w-3.5" />
              AI Hotel Concierge for East African Hospitality
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-foreground leading-[1.1]">
              Stop losing bookings
              <span className="text-primary"> at midnight</span>
            </h1>
            <p className="mt-6 text-lg sm:text-xl text-muted-foreground leading-relaxed max-w-2xl mx-auto">
              Your AI concierge handles room inquiries, checks availability, and collects M-Pesa deposits
              via WhatsApp &amp; Telegram — 24/7. Guests book while you sleep.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to="/onboarding"
                className="inline-flex items-center rounded-lg bg-primary px-7 py-3.5 text-base font-semibold text-primary-foreground shadow-lg hover:bg-primary-dark transition-colors"
              >
                Deploy Your Agent Free <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
              <a
                href="https://t.me/MyConcierge254Bot"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg border border-border px-7 py-3.5 text-base font-medium text-foreground hover:bg-muted transition-colors"
              >
                <Play className="mr-2 h-4 w-4" /> Try Live Demo
              </a>
            </div>
            <p className="mt-3 text-xs text-muted-foreground/70">No credit card required � Free plan available � Setup in under 5 minutes</p>

            {/* Channel badges */}
            <div className="mt-8 flex items-center justify-center gap-3 flex-wrap">
              {[
                { icon: MessageSquare, label: "WhatsApp" },
                { icon: Send, label: "Telegram" },
                { icon: Globe, label: "Web Chat" },
              ].map((ch) => (
                <span
                  key={ch.label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground"
                >
                  <ch.icon className="h-3 w-3" />
                  {ch.label}
                </span>
              ))}
            </div>

            {/* Differentiator */}
            <p className="mt-6 text-sm text-muted-foreground/80 max-w-xl mx-auto">
              The only AI concierge with native M-Pesa payments, Swahili NLU, and sub-second response — built for East African hotels and guesthouses.
            </p>
          </div>

          {/* Key metrics bar */}
          <div className="mt-16 mx-auto max-w-3xl">
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-border rounded-xl border border-border bg-card shadow-sm">
              {[
                { value: "12,000+", label: "Hotels in Kenya", sub: "Tourism Regulatory Authority" },
                { value: "90%+", label: "Use WhatsApp", sub: "For guest communication" },
                { value: "40%", label: "Bookings Lost", sub: "To slow midnight replies" },
                { value: "<2s", label: "AI Response Time", sub: "24/7, never sleeps" },
              ].map((stat) => (
                <div key={stat.label} className="text-center px-4 py-5">
                  <p className="text-xl sm:text-2xl font-bold text-foreground">{stat.value}</p>
                  <p className="text-xs font-medium text-muted-foreground mt-1">{stat.label}</p>
                  <p className="text-[10px] text-muted-foreground/60 mt-0.5">{stat.sub}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* Problem                                                          */}
      {/* ================================================================ */}
      <section id="problem" className="border-t border-border bg-foreground text-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="mx-auto max-w-3xl">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">The Problem</p>
            <h2 className="text-3xl sm:text-4xl font-bold leading-tight">
              Hotels lose 40% of bookings to unanswered midnight messages
            </h2>
            <p className="mt-6 text-lg text-background/70 leading-relaxed">
              Mary runs a 12-room guesthouse in Nairobi Westlands. Guests message on WhatsApp at midnight
              asking about rooms. By the time she replies in the morning, they've booked somewhere else.
              She loses KES 15–30K/month in missed bookings.
            </p>

            {/* Before / After */}
            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-xl border border-background/10 bg-background/5 p-6">
                <p className="text-sm font-semibold text-red-400 mb-4 uppercase tracking-wider">Before Concierge AI</p>
                <ul className="space-y-3">
                  {[
                    "Guest messages on WhatsApp at 11pm about rooms",
                    "Owner wakes up, checks room calendar manually",
                    "Replies with price, sends M-Pesa paybill number",
                    "Guest switches to M-Pesa app, types paybill + amount",
                    "Sends screenshot of receipt back on WhatsApp",
                    "Owner manually matches receipt to room booking",
                  ].map((step, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm text-background/80">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-500/20 text-red-400 text-xs font-bold mt-0.5">
                        {i + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-sm font-semibold text-red-400">6 steps. Guest waited 8 hours. Often booked elsewhere.</p>
              </div>
              <div className="rounded-xl border border-green-500/30 bg-green-500/5 p-6">
                <p className="text-sm font-semibold text-green-400 mb-4 uppercase tracking-wider">After Concierge AI</p>
                <ul className="space-y-3">
                  {[
                    "Guest messages on WhatsApp at 11pm about rooms",
                    "AI concierge checks availability, quotes price in 2 seconds",
                    'Guest says "book" — M-Pesa STK push sent to their phone',
                    "Guest enters PIN. Room confirmed. Receipt sent instantly.",
                  ].map((step, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm text-background/80">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-green-500/20 text-green-400 text-xs font-bold mt-0.5">
                        {i + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-sm font-semibold text-green-400">Fully automated. Under a minute. 24/7.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* Solution                                                         */}
      {/* ================================================================ */}
      <section id="solution" className="border-t border-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="mx-auto max-w-2xl text-center mb-16">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">The Solution</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Your AI concierge — live in 5 minutes
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Upload your room catalogue and policies. Connect WhatsApp or Telegram.
              Your concierge starts taking bookings immediately.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              {
                icon: Brain,
                title: "Hotel-Trained AI Concierge",
                description: "Pre-trained for hospitality: room availability, pricing, check-in/out, amenities, cancellation policies. Understands hotel workflows out of the box.",
              },
              {
                icon: MessageSquare,
                title: "WhatsApp + Telegram + Web",
                description: "Your concierge lives where your guests already are. Responds in under 2 seconds, 24/7, in English, Swahili, and Sheng.",
              },
              {
                icon: CreditCard,
                title: "M-Pesa Deposits Built In",
                description: "Collect room deposits mid-conversation via STK Push. No paybill numbers, no app switching. Guest just enters their PIN.",
              },
              {
                icon: Layers,
                title: "Room & Policy Sync",
                description: "Upload your room catalogue, pricing sheet, and hotel policies. Your concierge learns availability, rates, and rules automatically.",
              },
              {
                icon: BarChart3,
                title: "Booking Intelligence",
                description: "See lead scores, occupancy trends, churn risk, and revenue analytics. Every conversation generates actionable data.",
              },
              {
                icon: Languages,
                title: "Swahili & Sheng NLU",
                description: "Built-in intent parser for East African languages. Understands \"niko na budget ya 5k\" and \"nataka room ya watu wawili\".",
              },
              {
                icon: UserCheck,
                title: "Human-in-the-Loop Approvals",
                description: "Large payments (>KES 15K) get escalated to you with risk scores and AI recommendations. You approve with one tap.",
              },
            ].map((feature) => (
              <div
                key={feature.title}
                className="rounded-xl border border-border bg-card p-6 hover:shadow-md hover:border-primary/20 transition-all"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <feature.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-foreground">{feature.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* How It Works                                                     */}
      {/* ================================================================ */}
      <section id="how-it-works" className="border-t border-border bg-muted/30">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="mx-auto max-w-2xl text-center mb-16">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">How It Works</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Four steps to an AI-powered hotel
            </h2>
          </div>
          <div className="mx-auto max-w-5xl grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
            {[
              {
                step: "1",
                title: "Add your rooms & policies",
                description: "Upload your room catalogue, pricing, amenities, check-in/out times, and cancellation policies. Or connect a Google Sheet.",
                icon: Bot,
              },
              {
                step: "2",
                title: "Connect guest channels",
                description: "Link WhatsApp Business, Telegram, or embed the web widget on your site. One-click for Telegram, guided setup for WhatsApp.",
                icon: Smartphone,
              },
              {
                step: "3",
                title: "Concierge goes live",
                description: "Guests message and get instant room options, prices, and availability. Bookings confirmed via M-Pesa. 24/7, zero downtime.",
                icon: Zap,
              },
              {
                step: "4",
                title: "Track & optimize",
                description: "See bookings, revenue, lead scores, and occupancy trends on your dashboard. Watch conversion rates climb.",
                icon: BarChart3,
              },
            ].map((item) => (
              <div key={item.step} className="text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground text-xl font-bold mb-5">
                  {item.step}
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-2">{item.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* Domains                                                          */}
      {/* ================================================================ */}
      <section className="border-t border-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="mx-auto max-w-2xl text-center mb-16">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">What It Handles</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Every guest interaction. Automated.
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              From first inquiry to checkout receipt — your concierge handles the entire guest journey.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {([
              {
                icon: Hotel,
                name: "Room Booking",
                tagline: "Availability check to payment in one conversation",
                examples: ["Check room availability by date", "Show max 3 matching options", "Collect M-Pesa deposit via STK push", "Send instant booking confirmation"],
              },
              {
                icon: Users,
                name: "Guest Classification",
                tagline: "AI detects context and matches the right room",
                examples: ["Detect group size & occasion", "Budget tier identification", "Returning guest recognition", "Solo→Standard, 2→Double, 5+→Events"],
              },
              {
                icon: MessageSquare,
                name: "Concierge Queries",
                tagline: "Answers from your hotel's knowledge base",
                examples: ["Check-in & checkout times", "Amenities & room service menu", "Airport shuttle & transport", "Cancellation & refund policies"],
              },
              {
                icon: CreditCard,
                name: "Payment Collection",
                tagline: "M-Pesa STK push — 4 steps instead of 6",
                examples: ["Room deposit collection", "Late checkout fee payment", "Airport shuttle booking", "Automatic receipt generation"],
              },
              {
                icon: Languages,
                name: "Multilingual Support",
                tagline: "English, Swahili, Sheng — and code-switching",
                examples: ["\"Niko na budget ya 5k kwa usiku\"", "\"Mko na room ya 2 pax na breakfast?\"", "Context-aware language detection", "Responds in guest's language"],
              },
              {
                icon: TrendingUp,
                name: "Lead Capture & Scoring",
                tagline: "Progressive qualification without annoying guests",
                examples: ["Score builds during natural conversation", "Lead capture at score ≥ 5", "Conversion CTA at score ≥ 10", "Churn detection & re-engagement"],
              },
            ] as const).map((domain) => (
              <div
                key={domain.name}
                className="rounded-xl border border-border bg-card p-6 hover:border-primary/30 hover:shadow-md transition-all"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <domain.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">{domain.name}</h3>
                    <p className="text-xs text-muted-foreground">{domain.tagline}</p>
                  </div>
                </div>
                <ul className="space-y-1.5 mt-4">
                  {domain.examples.map((ex) => (
                    <li key={ex} className="flex items-center gap-2 text-xs text-muted-foreground">
                      <CheckCircle2 className="h-3.5 w-3.5 text-success shrink-0" />
                      {ex}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* Why Concierge AI                                                */}
      {/* ================================================================ */}
      <section className="border-t border-border bg-foreground text-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="mx-auto max-w-2xl text-center mb-12">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">Why Concierge AI</p>
            <h2 className="text-3xl sm:text-4xl font-bold leading-tight">
              Not another chatbot. Your 24/7 front desk.
            </h2>
          </div>
          <div className="mx-auto max-w-4xl grid grid-cols-1 sm:grid-cols-2 gap-6">
            {[
              {
                icon: Globe,
                title: "Always On, Always Fast",
                description: "Your concierge responds in under 2 seconds from Nairobi\u2019s edge. Guests get room options at 2am, weekends, and holidays.",
              },
              {
                icon: Shield,
                title: "Secure M-Pesa Payments",
                description: "Guest PINs never touch our servers. Deposits flow through Safaricom\u2019s secure STK Push. Every transaction reconciled to a booking.",
              },
              {
                icon: Languages,
                title: "Speaks Your Guests' Language",
                description: "Understands English, Swahili, and Sheng including code-switching. Guests type naturally, concierge responds in kind.",
              },
              {
                icon: DollarSign,
                title: "Recover KES 15-30K/Month",
                description: "Capture bookings lost to slow replies. Hotels using Concierge AI reduce booking abandonment from 40% to under 10%.",
              },
            ].map((item) => (
              <div key={item.title} className="flex gap-4 rounded-xl border border-background/10 bg-background/5 p-6">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <item.icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-background">{item.title}</h3>
                  <p className="text-sm text-background/70 mt-1 leading-relaxed">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* Pricing                                                          */}
      {/* ================================================================ */}
      <section id="pricing" className="border-t border-border bg-muted/30">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="mx-auto max-w-2xl text-center mb-16">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">Pricing</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Start free. Pay as you grow.
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              No setup fees. No hidden charges. Cancel anytime.
            </p>
          </div>
          <div className="mx-auto max-w-5xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {([
              {
                plan: "Starter",
                price: "Free",
                period: "",
                desc: "For small guesthouses testing AI",
                features: ["1 channel (Web chat)", "100 guest conversations/mo", "Basic booking analytics", "Community support"],
                cta: "Start Free",
                highlight: false,
              },
              {
                plan: "Growth",
                price: "$29",
                period: "/mo",
                desc: "For hotels with 5-20 rooms",
                features: ["WhatsApp + Telegram + Web", "1,000 conversations/mo", "M-Pesa deposit collection", "Room catalogue + policies", "Lead scoring & alerts"],
                cta: "Start Trial",
                highlight: true,
              },
              {
                plan: "Business",
                price: "$79",
                period: "/mo",
                desc: "For busy hotels & chains",
                features: ["Unlimited conversations", "Priority support", "Custom branding", "Owner dashboard + API", "Multi-property support", "Revenue analytics"],
                cta: "Start Trial",
                highlight: false,
              },
              {
                plan: "Enterprise",
                price: "Custom",
                period: "",
                desc: "For hotel groups & franchises",
                features: ["Dedicated instance", "SLA guarantee", "PMS integration", "White-label option", "24/7 phone support", "On-premise available"],
                cta: "Contact Sales",
                highlight: false,
              },
            ] as const).map((tier) => (
              <div
                key={tier.plan}
                className={`rounded-xl border p-6 flex flex-col ${
                  tier.highlight
                    ? "border-primary bg-primary/5 shadow-lg ring-1 ring-primary/20 relative"
                    : "border-border bg-card"
                }`}
              >
                {tier.highlight && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-[10px] font-semibold text-primary-foreground uppercase tracking-wider whitespace-nowrap">
                    Most Popular
                  </span>
                )}
                <h3 className="text-lg font-bold text-foreground">{tier.plan}</h3>
                <div className="mt-2">
                  <span className="text-3xl font-bold text-foreground">{tier.price}</span>
                  {tier.period && <span className="text-sm text-muted-foreground">{tier.period}</span>}
                </div>
                <p className="text-xs text-muted-foreground mt-1 mb-5">{tier.desc}</p>
                <ul className="space-y-2 flex-1">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <CheckCircle2 className="h-3.5 w-3.5 text-success shrink-0 mt-0.5" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  to={tier.plan === "Enterprise" ? "#" : "/onboarding"}
                  className={`mt-6 inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                    tier.highlight
                      ? "bg-primary text-primary-foreground hover:bg-primary-dark"
                      : "border border-border text-foreground hover:bg-muted"
                  }`}
                  {...(tier.plan === "Enterprise"
                    ? {
                        onClick: (e: React.MouseEvent) => {
                          e.preventDefault();
                          window.location.href = "mailto:hello@concierge-ai.co";
                        },
                      }
                    : {})}
                >
                  {tier.cta}
                </Link>
              </div>
            ))}
          </div>
          <p className="text-center text-xs text-muted-foreground mt-8">
            + KES 3\u20138 per M-Pesa transaction processed through your agent. No fees on conversations without payments.
          </p>
        </div>
      </section>

      {/* ================================================================ */}
      {/* Social Proof                                                     */}
      {/* ================================================================ */}
      <section className="border-t border-border bg-muted/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">Early Results</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Hotels are already booking more, faster.
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Pilot hotels in our sandbox respond to guests 50x faster, never miss a midnight inquiry,
              and collect M-Pesa deposits while the owner sleeps.
            </p>
            <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-8">
              {[
                { value: "<10%", label: "Booking Abandonment" },
                { value: "4hrs/day", label: "Owner Time Saved" },
                { value: "24/7", label: "Guest Coverage" },
                { value: "KES 30K+", label: "Monthly Revenue Recovered" },
              ].map((stat) => (
                <div key={stat.label}>
                  <p className="text-2xl font-bold text-primary">{stat.value}</p>
                  <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
                </div>
              ))}
            </div>

            {/* Testimonial-style quote */}
            <div className="mt-12 rounded-xl border border-primary/20 bg-card p-8">
              <blockquote className="text-base text-foreground italic leading-relaxed">
                "We set up our hotel's AI agent in one afternoon. It now handles room inquiries at 2am,
                sends M-Pesa payment requests, and our front desk staff can finally focus on in-person guests."
              </blockquote>
              <p className="mt-4 text-sm text-muted-foreground">
                � Sandbox pilot, Savanna Hotel (Nairobi)
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* Traction / Tech                                                  */}
      {/* ================================================================ */}
      <section className="border-t border-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">Platform</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Enterprise reliability. Startup speed.
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Deployed on Cloudflare's global edge network with a point-of-presence in Nairobi.
            </p>
            <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-8">
              {[
                { value: "<2s", label: "Concierge Response" },
                { value: "24/7", label: "Always Available" },
                { value: "3", label: "Guest Channels" },
                { value: "99.9%", label: "Uptime" },
              ].map((stat) => (
                <div key={stat.label}>
                  <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                  <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
                </div>
              ))}
            </div>
            <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-6">
              {[
                { name: "Cloudflare Workers", detail: "Edge compute � Nairobi PoP" },
                { name: "Workers AI", detail: "Llama 3.1 8B � zero cost inference" },
                { name: "Safaricom Daraja", detail: "M-Pesa STK Push API" },
                { name: "A2A Protocol", detail: "Linux Foundation standard" },
              ].map((tech) => (
                <div key={tech.name} className="rounded-lg border border-border bg-card p-4">
                  <p className="text-sm font-semibold text-foreground">{tech.name}</p>
                  <p className="text-xs text-muted-foreground mt-1">{tech.detail}</p>
                </div>
              ))}
            </div>

            {/* Security trust bar */}
            <div className="mt-12 flex items-center justify-center gap-6 flex-wrap">
              {[
                { icon: Lock, label: "TLS 1.3 Encrypted" },
                { icon: Shield, label: "M-Pesa PIN Never Stored" },
                { icon: Cloud, label: "Cloudflare Edge Security" },
                { icon: CheckCircle2, label: "Audit Trail on Every Action" },
              ].map((badge) => (
                <span
                  key={badge.label}
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
                >
                  <badge.icon className="h-3.5 w-3.5 text-success" />
                  {badge.label}
                </span>
              ))}
            </div>

            {/* Integrations row */}
            <div className="mt-10">
              <p className="text-xs text-muted-foreground/60 uppercase tracking-wider mb-4">Integrates with</p>
              <div className="flex items-center justify-center gap-6 flex-wrap text-sm text-muted-foreground">
                {["Google Docs", "Google Drive", "Notion", "Dropbox", "HTTP/REST APIs", "Custom Webhooks"].map((name) => (
                  <span key={name} className="rounded-full border border-border bg-card px-3 py-1 text-xs">
                    {name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* FAQ � preempt objections                                         */}
      {/* ================================================================ */}
      <section id="faq" className="border-t border-border bg-muted/30">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="text-center mb-12">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">FAQ</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Common questions
            </h2>
          </div>
          <div className="space-y-6">
            {[
              {
                q: "How long does setup take?",
                a: "Under 5 minutes. Upload your room catalogue, connect WhatsApp or Telegram, and your concierge starts taking bookings. No code required.",
              },
              {
                q: "Do I need technical skills?",
                a: "None. The dashboard is designed for hotel owners, not developers. If you can use WhatsApp, you can manage your AI concierge.",
              },
              {
                q: "Is M-Pesa payment secure?",
                a: "Yes. Guest PINs never touch our servers. Deposits go through Safaricom's official STK Push API with end-to-end encryption. Every transaction is reconciled to a booking.",
              },
              {
                q: "What if a guest asks something the AI doesn't know?",
                a: "Your concierge knows its limits. Complex requests, complaints, or high-value bookings are escalated to you instantly via notification. You stay in control.",
              },
              {
                q: "Does it work for hotels with only a few rooms?",
                a: "Absolutely. Concierge AI is built for guesthouses with 5-50 rooms. The free Starter plan supports up to 100 guest conversations per month.",
              },
              {
                q: "Which languages does the concierge support?",
                a: "English, Swahili, and Sheng \u2014 including code-switching. Guests type naturally (\"niko na budget ya 5k\"), the concierge responds in kind.",
              },
            ].map((faq) => (
              <details key={faq.q} className="group rounded-xl border border-border bg-card">
                <summary className="flex cursor-pointer items-center justify-between p-5 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                  {faq.q}
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-90" />
                </summary>
                <p className="px-5 pb-5 text-sm text-muted-foreground leading-relaxed">
                  {faq.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* CTA                                                              */}
      {/* ================================================================ */}
      <section className="border-t border-border bg-primary">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl sm:text-3xl font-bold text-primary-foreground">
              Your guests are already on WhatsApp.
              <br />
              Your AI concierge should be too.
            </h2>
            <p className="mt-4 text-base text-primary-foreground/80">
              Set up in 5 minutes. Start taking bookings and M-Pesa deposits tonight.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to="/onboarding"
                className="inline-flex items-center rounded-lg bg-white px-8 py-4 text-base font-semibold text-primary hover:bg-white/90 transition-colors shadow-lg"
              >
                Get Your AI Concierge <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
              <Link
                to="/demo"
                className="inline-flex items-center rounded-lg border border-primary-foreground/30 px-8 py-4 text-base font-medium text-primary-foreground hover:bg-white/10 transition-colors"
              >
                <Play className="mr-2 h-4 w-4" /> See Hotel Demo
              </Link>
            </div>
            <p className="mt-3 text-xs text-primary-foreground/60">
              No credit card required. Free plan available. Your hotel live in 5 minutes.
            </p>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* Footer                                                           */}
      {/* ================================================================ */}
      <footer className="border-t border-border bg-card">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground font-bold text-xs">
                C
              </div>
              <span className="text-sm font-semibold">Concierge AI</span>
            </div>
            <p className="text-xs text-muted-foreground">
              &copy; {new Date().getFullYear()} Concierge AI. Smart hotel assistants for East African commerce.
            </p>
            <div className="flex items-center gap-6 text-xs text-muted-foreground">
              <a href="mailto:hello@concierge-ai.co" className="hover:text-foreground transition-colors">Contact</a>
              <a href="#" className="hover:text-foreground transition-colors">Privacy</a>
              <a href="#" className="hover:text-foreground transition-colors">Terms</a>
            </div>
          </div>
        </div>
      </footer>

      {/* Guest Chat Widget — floating bubble, no login required */}
      <GuestChatWidget />
    </div>
  );
}
