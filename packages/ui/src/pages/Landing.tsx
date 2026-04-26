import { Link } from "react-router-dom";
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
  Building2,
  Stethoscope,
  Home,
  ShoppingBag,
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
} from "lucide-react";

// ---------------------------------------------------------------------------
// Landing Page — Kynes MAP (YC-optimized)
// ---------------------------------------------------------------------------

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
              K
            </div>
            <span className="text-lg font-semibold tracking-tight">Kynes</span>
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
              Built for East Africa's Mobile Money Economy
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-foreground leading-[1.1]">
              Never miss a customer message
              <span className="text-primary"> or payment</span> again
            </h1>
            <p className="mt-6 text-lg sm:text-xl text-muted-foreground leading-relaxed max-w-2xl mx-auto">
              Deploy an AI agent that handles WhatsApp conversations, answers from your knowledge base,
              and collects M-Pesa payments — 24/7. No code. Live in minutes.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to="/onboarding"
                className="inline-flex items-center rounded-lg bg-primary px-7 py-3.5 text-base font-semibold text-primary-foreground shadow-lg hover:bg-primary-dark transition-colors"
              >
                Deploy Your Agent Free <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
              <a
                href="https://t.me/kynesSME_bot"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg border border-border px-7 py-3.5 text-base font-medium text-foreground hover:bg-muted transition-colors"
              >
                <Play className="mr-2 h-4 w-4" /> Try Live Demo
              </a>
            </div>
            <p className="mt-3 text-xs text-muted-foreground/70">No credit card required · Free plan available · Setup in under 5 minutes</p>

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
              The only AI agent platform with native M-Pesa payments, Swahili NLU, and edge-speed response — built specifically for East African businesses.
            </p>
          </div>

          {/* Key metrics bar */}
          <div className="mt-16 mx-auto max-w-3xl">
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-border rounded-xl border border-border bg-card shadow-sm">
              {[
                { value: "$2.1T", label: "Mobile Money Market", sub: "GSMA 2025" },
                { value: "593M", label: "Active Mobile Wallets", sub: "Sub-Saharan Africa" },
                { value: "53M+", label: "Kenya Population", sub: "37.9M on M-Pesa" },
                { value: "5", label: "Industry Verticals", sub: "Live in platform" },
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
              East African SMEs run their entire business through WhatsApp. Manually.
            </h2>
            <p className="mt-6 text-lg text-background/70 leading-relaxed">
              Every customer inquiry, price quote, booking confirmation, and payment collection
              happens through back-and-forth chat messages. Business owners are the bottleneck — they can't
              sleep, can't scale, and lose customers to slow replies.
            </p>

            {/* Before / After */}
            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-xl border border-background/10 bg-background/5 p-6">
                <p className="text-sm font-semibold text-red-400 mb-4 uppercase tracking-wider">Before Kynes</p>
                <ul className="space-y-3">
                  {[
                    "Customer messages on WhatsApp at 11pm",
                    "Owner checks availability manually",
                    "Quotes price, sends M-Pesa paybill number",
                    "Customer switches to M-Pesa, types paybill + amount",
                    "Sends screenshot of receipt back on WhatsApp",
                    "Owner manually matches receipt to booking",
                  ].map((step, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm text-background/80">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-500/20 text-red-400 text-xs font-bold mt-0.5">
                        {i + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-sm font-semibold text-red-400">6 steps. 15+ minutes. Often abandoned.</p>
              </div>
              <div className="rounded-xl border border-green-500/30 bg-green-500/5 p-6">
                <p className="text-sm font-semibold text-green-400 mb-4 uppercase tracking-wider">After Kynes</p>
                <ul className="space-y-3">
                  {[
                    "Customer messages on WhatsApp at 11pm",
                    "AI agent checks availability, quotes price instantly",
                    'Customer says "pay" — M-Pesa STK push sent to phone',
                    "Customer enters PIN on their phone. Done.",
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
              Deploy an AI agent for your business in 5 minutes
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Upload your knowledge base. Connect WhatsApp or Telegram.
              Your AI agent starts handling customers immediately.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              {
                icon: Brain,
                title: "Domain-Trained AI Agents",
                description: "Pre-trained for hotels, clinics, real estate, property management, and retail. Understands industry workflows out of the box.",
              },
              {
                icon: MessageSquare,
                title: "WhatsApp + Telegram Native",
                description: "Your agent lives where your customers already are. Responds instantly, 24/7, in English, Swahili, and Sheng.",
              },
              {
                icon: CreditCard,
                title: "M-Pesa Payments Built In",
                description: "Collect payments mid-conversation via STK Push. No paybill numbers, no app switching. Customer just enters their PIN.",
              },
              {
                icon: Layers,
                title: "Knowledge Base Sync",
                description: "Connect Google Docs, Notion, or upload files. Your agent learns your menu, pricing, availability, and policies automatically.",
              },
              {
                icon: BarChart3,
                title: "Business Intelligence",
                description: "Every conversation generates data. See lead scores, churn risk, revenue analytics, and customer insights in real-time.",
              },
              {
                icon: Languages,
                title: "Swahili & Sheng NLU",
                description: 'Built-in intent parser for East African languages. Understands "nipe bei" (give me price) and "nataka kulipa" (I want to pay).',
              },
              {
                icon: UserCheck,
                title: "Smart Human Escalation",
                description: "Your agent knows its limits. Complex issues, angry customers, or high-value deals get routed to the business owner instantly via notification.",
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
              Four steps to an AI-powered business
            </h2>
          </div>
          <div className="mx-auto max-w-5xl grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
            {[
              {
                step: "1",
                title: "Upload your knowledge",
                description: "Add your menu, price list, room catalog, or FAQ. Connect Google Docs, Notion, or Dropbox for auto-sync.",
                icon: Bot,
              },
              {
                step: "2",
                title: "Connect your channels",
                description: "Link WhatsApp Business, Telegram, or embed our web widget. One-click setup for Telegram, guided setup for WhatsApp.",
                icon: Smartphone,
              },
              {
                step: "3",
                title: "Your agent goes live",
                description: "Customers message your business and get instant, accurate responses. Payments collected via M-Pesa. 24/7, no downtime.",
                icon: Zap,
              },
              {
                step: "4",
                title: "Optimize & grow",
                description: "See analytics, refine responses, track leads, and watch your conversion rates climb — all from your dashboard.",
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
            <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">Industry Verticals</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              One platform. Five industries. Purpose-built agents.
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Each agent comes pre-trained with industry knowledge, workflows, and conversation patterns.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {([
              {
                icon: Hotel,
                name: "Hotels & Hospitality",
                tagline: "Bookings, room service, and guest management — 24/7",
                examples: ["Room availability & booking", "Menu & pricing inquiries", "Guest check-in automation", "Payment collection via M-Pesa"],
              },
              {
                icon: Stethoscope,
                name: "Clinics & Healthcare",
                tagline: "Appointments, triage, and patient communication",
                examples: ["Appointment scheduling", "Prescription reminders", "Lab result notifications", "Consultation fee collection"],
              },
              {
                icon: Building2,
                name: "Real Estate Agencies",
                tagline: "Listings, viewings, and lead qualification on autopilot",
                examples: ["Property search by criteria", "Viewing scheduling", "Price & availability", "Deposit collection"],
              },
              {
                icon: Home,
                name: "Landlords & Property Mgmt",
                tagline: "Rent collection, maintenance, and tenant comms",
                examples: ["Automated rent reminders", "Maintenance ticket creation", "Unit availability", "Balance & statement queries"],
              },
              {
                icon: ShoppingBag,
                name: "Retail & Duka",
                tagline: "Product catalogue, pricing, and payments — via chat",
                examples: ["Product browsing & search", "Price & availability inquiries", "Catalogue management", "Mobile payment collection"],
              },
              {
                icon: TrendingUp,
                name: "Coming Next",
                tagline: "Expanding to logistics, education, and agriculture",
                examples: ["Fleet & delivery tracking", "School fee collection", "Farm produce marketplace", "Custom domain agents"],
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
      {/* Why Kynes                                                        */}
      {/* ================================================================ */}
      <section className="border-t border-border bg-foreground text-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="mx-auto max-w-2xl text-center mb-12">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">Why Kynes</p>
            <h2 className="text-3xl sm:text-4xl font-bold leading-tight">
              Not another chatbot. A full business operating system.
            </h2>
          </div>
          <div className="mx-auto max-w-4xl grid grid-cols-1 sm:grid-cols-2 gap-6">
            {[
              {
                icon: Globe,
                title: "Always On, Always Fast",
                description: "Your AI agent responds in under 50ms from Nairobi's edge — faster than any human. Customers get instant answers at 2am, on weekends, and during holidays.",
              },
              {
                icon: Shield,
                title: "Secure M-Pesa Payments",
                description: "M-Pesa PIN never touches our servers. Payments flow through Safaricom's secure STK Push. Every transaction is logged, auditable, and reconciled automatically.",
              },
              {
                icon: Languages,
                title: "Speaks Your Language",
                description: "Your agent understands English, Swahili, and Sheng — including code-switching. Customers type naturally, your agent responds in kind.",
              },
              {
                icon: DollarSign,
                title: "No Hiring, No Training",
                description: "Replace a 3-person customer service team for $29/month. Your agent never calls in sick, never forgets your menu, and never misquotes a price.",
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
                desc: "For solo businesses testing AI",
                features: ["1 channel (Web)", "100 conversations/mo", "Basic analytics", "Community support"],
                cta: "Start Free",
                highlight: false,
              },
              {
                plan: "Growth",
                price: "$29",
                period: "/mo",
                desc: "For growing SMEs",
                features: ["All 4 channels", "1,000 conversations/mo", "M-Pesa payments", "Knowledge base + FAQ", "Lead scoring"],
                cta: "Start Trial",
                highlight: true,
              },
              {
                plan: "Business",
                price: "$79",
                period: "/mo",
                desc: "For established businesses",
                features: ["Unlimited conversations", "Priority support", "Custom branding", "API access", "Multi-channel support", "Advanced analytics"],
                cta: "Start Trial",
                highlight: false,
              },
              {
                plan: "Enterprise",
                price: "Custom",
                period: "",
                desc: "For large organizations",
                features: ["Dedicated instance", "SLA guarantee", "Custom integrations", "White-label option", "24/7 phone support", "On-premise available"],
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
                          window.location.href = "mailto:hello@kynes.co";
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
              Built in public. Shipping fast.
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              5 businesses in our sandbox are testing AI agents that respond 50x faster,
              never miss an inquiry, and collect payments while the owner sleeps.
            </p>
            <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-8">
              {[
                { value: "50x", label: "Faster Response" },
                { value: "24/7", label: "Always Available" },
                { value: "0", label: "Missed Inquiries" },
                { value: "<1 min", label: "Payment Collection" },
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
                — Sandbox pilot, Savanna Hotel (Nairobi)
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
              Live and shipping on the edge
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Deployed on Cloudflare's global edge network with a point-of-presence in Nairobi.
            </p>
            <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-8">
              {[
                { value: "5", label: "Live Demo Tenants" },
                { value: "15+", label: "Feature Modules" },
                { value: "<50ms", label: "Agent Response" },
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
                { name: "Cloudflare Workers", detail: "Edge compute — Nairobi PoP" },
                { name: "Workers AI", detail: "Llama 3.1 8B — zero cost inference" },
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
      {/* FAQ — preempt objections                                         */}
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
                a: "Under 5 minutes. Upload your knowledge base, connect your WhatsApp or Telegram channel, and your agent is live. No code required.",
              },
              {
                q: "Do I need technical skills?",
                a: "None. The dashboard is designed for business owners, not developers. If you can use WhatsApp, you can manage your AI agent.",
              },
              {
                q: "Is M-Pesa payment secure?",
                a: "Yes. Customer PINs never touch our servers. Payments go through Safaricom's official STK Push API with end-to-end encryption. Every transaction has an audit trail.",
              },
              {
                q: "What happens when the AI can't answer?",
                a: "Your agent knows its limits. Complex questions, upset customers, or high-value deals are escalated to you instantly via notification. You stay in control.",
              },
              {
                q: "Can I cancel anytime?",
                a: "Yes. No contracts, no setup fees, no cancellation penalties. Downgrade to the free Starter plan anytime.",
              },
              {
                q: "Which languages does the agent support?",
                a: "English, Swahili, and Sheng — including code-switching. Your customers type naturally, the agent responds in kind.",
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
              Your customers are already on WhatsApp.
              <br />
              Your AI agent should be too.
            </h2>
            <p className="mt-4 text-base text-primary-foreground/80">
              Deploy your business agent in minutes. Start collecting M-Pesa payments tonight.
            </p>
            <div className="mt-8">
              <Link
                to="/onboarding"
                className="inline-flex items-center rounded-lg bg-white px-8 py-4 text-base font-semibold text-primary hover:bg-white/90 transition-colors shadow-lg"
              >
                Deploy Your Agent Free <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
              <p className="mt-3 text-xs text-primary-foreground/60">
                No credit card required · Free plan available · Setup in under 5 minutes
              </p>
            </div>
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
                K
              </div>
              <span className="text-sm font-semibold">Kynes</span>
            </div>
            <p className="text-xs text-muted-foreground">
              &copy; {new Date().getFullYear()} Kynes.ai. AI agents for East African commerce.
            </p>
            <div className="flex items-center gap-6 text-xs text-muted-foreground">
              <a href="mailto:hello@kynes.co" className="hover:text-foreground transition-colors">Contact</a>
              <a href="#" className="hover:text-foreground transition-colors">Privacy</a>
              <a href="#" className="hover:text-foreground transition-colors">Terms</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
