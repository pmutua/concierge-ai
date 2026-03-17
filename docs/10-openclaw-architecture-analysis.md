# OpenClaw Architecture Analysis — Blueprint for Kynes MAP



| Field | Value |
|---|---|
| Document | OpenClaw Repository Architecture Analysis & Reuse Blueprint |
| Version | 1.0 |
| Date | July 2025 |
| Status | Complete — Engineering Reference |
| Authors | Senior Backend Architect |
| Classification | CONFIDENTIAL — Internal Engineering |
| Source Repository | openclaw-main (MIT License) |
| Kynes Source Docs | 03-worker-runtime-design.md, 02-system-architecture.md, 04-domain-subagent-architecture.md |

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Repository Structure Overview](#2-repository-structure-overview)
3. [Core Architecture Patterns](#3-core-architecture-patterns)
4. [The Gateway — Central Orchestration Engine](#4-the-gateway)
5. [Channel Abstraction Layer](#5-channel-abstraction-layer)
6. [Plugin System — Extensibility Architecture](#6-plugin-system)
7. [Agent Runtime & Sub-Agent Orchestration](#7-agent-runtime)
8. [ACP — Agent Communication Protocol](#8-acp)
9. [Session & Routing Architecture](#9-session-routing)
10. [Context Engine — Pluggable Memory](#10-context-engine)
11. [Hooks System — Lifecycle Extensibility](#11-hooks-system)
12. [Skills System](#12-skills-system)
13. [Security Architecture](#13-security-architecture)
14. [Configuration System](#14-configuration-system)
15. [Request Flow — End-to-End Trace](#15-request-flow)
16. [Pattern Translation: OpenClaw → Kynes MAP](#16-pattern-translation)
17. [Reusable Blueprint Template](#17-reusable-blueprint)
18. [Improvements & Optimizations for Kynes Rebuild](#18-improvements)
19. [Architecture Decision Records](#19-adrs)

---

## 1. Executive Summary

OpenClaw is a **multi-channel AI gateway** — a TypeScript monorepo (pnpm workspaces, ~200K+ LOC) that accepts messages from 15+ messaging channels, routes them through configurable agents with tool/skill capabilities, and streams responses back. It runs as a self-hosted Node.js process (gateway server) with Docker, Fly.io, and Render deployment targets.

### Key Architecture Properties

| Property | OpenClaw Implementation | Kynes MAP Relevance |
|---|---|---|
| **Multi-channel ingress** | 15+ channels (WhatsApp, Telegram, Discord, Slack, Signal, iMessage, IRC, Line, etc.) via plugin-based channel adapters | Direct reuse — Kynes needs WhatsApp, Telegram, USSD, Web |
| **Agent orchestration** | Gateway Server + embedded Pi Agent runner with subagent spawning, depth limits, lifecycle events | Core pattern for Domain Orchestrator + Sub-Agent model |
| **Plugin architecture** | Extensions (`extensions/*`), Skills (`skills/*`), Hooks, Providers — all hot-loadable at runtime | Maps to Kynes Marketplace + Tenant Custom Sub-Agents |
| **Session management** | Per-channel, per-peer session keys with routing bindings, agent scope isolation | Maps to per-tenant, per-domain, per-subscriber sessions |
| **Agent Communication** | ACP (Agent Client Protocol) for inter-agent and external-agent communication | Parallel to A2A protocol for LangoPay delegation |
| **Context engine** | Pluggable memory with embedding-based retrieval, compaction, bootstrapping | Maps to Kynes per-session conversation context |
| **Security model** | Auth tokens, rate limiting, role-based method scopes, tool execution approvals, SSRF protection | Foundation for Kynes tenant isolation + subscriber auth |
| **Configuration** | Zod-validated YAML config, env var substitution, runtime overrides, config reload | Maps to per-tenant config with domain registry |

### Critical Insight

OpenClaw is a **single-tenant** system — one operator, one gateway, one config. Kynes MAP is fundamentally **multi-tenant**. The reuse strategy is: **adopt the runtime patterns and abstractions, not the deployment model**. Every OpenClaw concept (session keys, agent scope, channels, plugins) maps to Kynes, but must be indexed by `(tenantId, domainId)`.

---

## 2. Repository Structure Overview

```
openclaw/
├── openclaw.mjs              ← Node.js entry point (version check + bootstrap)
├── src/
│   ├── entry.ts              ← CLI entry point (respawn, profile, main dispatch)
│   ├── index.ts              ← Library exports for package consumers
│   ├── library.ts            ← Public API barrel (loadConfig, session ops, etc.)
│   ├── runtime.ts            ← Runtime env abstraction (log, error, exit)
│   │
│   ├── gateway/              ← ★ CORE: Gateway server (HTTP/WS, channel mgmt, agent dispatch)
│   │   ├── server.impl.ts    ← startGatewayServer() — the heart of the system
│   │   ├── boot.ts           ← Boot sequence (BOOT.md processing)
│   │   ├── server-channels.ts← Channel lifecycle management
│   │   ├── server-chat.ts    ← Agent event handling during chat
│   │   ├── server-plugins.ts ← Plugin loading at gateway startup
│   │   ├── server-cron.ts    ← Scheduled task execution
│   │   ├── server-http.ts    ← HTTP endpoint serving
│   │   ├── auth*.ts          ← Gateway auth (tokens, rate limiting, device auth)
│   │   ├── hooks-*.ts        ← Hook binding & execution
│   │   └── node-registry.ts  ← Connected node management
│   │
│   ├── channels/             ← ★ Channel abstraction layer
│   │   ├── registry.ts       ← Channel metadata registry (15+ channels)
│   │   ├── run-state-machine.ts ← Active run tracking per channel
│   │   ├── routing/          ← Message routing to sessions
│   │   ├── plugins/          ← Channel plugin interface
│   │   └── transport/        ← Channel transport layer
│   │
│   ├── agents/               ← ★ Agent runtime (the "intelligence layer")
│   │   ├── pi-embedded-runner/ ← Embedded AI agent execution
│   │   ├── subagent-registry.ts ← Sub-agent lifecycle & tracking
│   │   ├── subagent-spawn.ts   ← Sub-agent creation
│   │   ├── skills/           ← Skill loading, installation, workspace management
│   │   ├── sandbox/          ← Sandboxed execution (Docker containers)
│   │   ├── system-prompt.ts  ← System prompt assembly
│   │   ├── model-catalog.ts  ← Available AI model registry
│   │   ├── bash-tools.*.ts   ← Shell execution tools (approval-gated)
│   │   └── openclaw-tools.ts ← Built-in agent tools
│   │
│   ├── plugins/              ← ★ Plugin framework
│   │   ├── registry.ts       ← Plugin registration (tools, hooks, channels, providers)
│   │   ├── loader.ts         ← Plugin loading from extension dirs
│   │   ├── runtime/          ← Plugin runtime context & API
│   │   ├── types.ts          ← PluginApi, Provider, Channel interfaces
│   │   └── services.ts       ← Plugin service lifecycle
│   │
│   ├── plugin-sdk/           ← ★ Public SDK for extension authors
│   │   ├── index.ts          ← Root exports (types only)
│   │   ├── core.ts           ← Core SDK surface
│   │   ├── channel-runtime.ts← Channel plugin runtime contract
│   │   ├── routing.ts        ← Routing utilities
│   │   └── sandbox.ts        ← Sandbox utilities
│   │
│   ├── acp/                  ← ★ Agent Client Protocol (inter-agent comms)
│   │   ├── server.ts         ← ACP server implementation
│   │   ├── session.ts        ← ACP session store (in-memory, 5K sessions)
│   │   ├── translator.ts     ← ACP ↔ Gateway event translation
│   │   └── types.ts          ← ACP types (session, options, agent info)
│   │
│   ├── config/               ← Configuration system (Zod-validated)
│   │   ├── config.ts         ← loadConfig(), schema, overrides
│   │   ├── schema.ts         ← Full config Zod schema
│   │   ├── sessions/         ← Session store management
│   │   └── types*.ts         ← Config type definitions per domain
│   │
│   ├── routing/              ← Session key resolution & agent routing
│   │   ├── resolve-route.ts  ← resolveAgentRoute() — channel → session → agent
│   │   ├── session-key.ts    ← Session key construction
│   │   └── bindings.ts       ← Channel-to-agent binding rules
│   │
│   ├── hooks/                ← Lifecycle hooks (bundled, workspace, plugin)
│   ├── memory/               ← Memory/RAG engine (embeddings, vector search)
│   ├── context-engine/       ← Pluggable context management
│   ├── security/             ← Audit, scanning, safe-regex, ACLs
│   ├── infra/                ← Infrastructure (ports, fs, restart, heartbeat, etc.)
│   ├── process/              ← Process management (exec, kill, lanes)
│   ├── logging/              ← Structured logging subsystem
│   └── secrets/              ← Secret management & runtime snapshots
│
├── extensions/               ← ★ Optional plugins (65+ extensions)
│   ├── anthropic/            ← AI provider: Anthropic Claude
│   ├── openai/               ← AI provider: OpenAI
│   ├── google/               ← AI provider: Google Gemini
│   ├── ollama/               ← AI provider: Local Ollama
│   ├── whatsapp/             ← Channel: WhatsApp (extension)
│   ├── telegram/             ← Channel: Telegram (extension)
│   ├── discord/              ← Channel: Discord (extension)
│   ├── slack/                ← Channel: Slack (extension)
│   ├── msteams/              ← Channel: MS Teams (extension)
│   ├── matrix/               ← Channel: Matrix (extension)
│   ├── memory-core/          ← Memory plugin: SQLite + embeddings
│   ├── memory-lancedb/       ← Memory plugin: LanceDB vectors
│   ├── voice-call/           ← Voice call channel
│   └── ... (65+ total)
│
├── skills/                   ← ★ Bundled skills (55+ capabilities)
│   ├── github/               ← GitHub integration
│   ├── slack/                ← Slack-specific skills
│   ├── notion/               ← Notion integration
│   ├── coding-agent/         ← Code writing agent
│   ├── mcporter/             ← MCP bridge
│   └── ... (55+ total)
│
├── packages/
│   ├── clawdbot/             ← Legacy package
│   └── moltbot/              ← ★ Legacy moltbot package (Kynes "moltworker" reference)
│
├── apps/                     ← Native app shells
│   ├── android/
│   ├── ios/
│   ├── macos/
│   └── shared/
│
├── ui/                       ← Web UI (control panel)
├── Dockerfile                ← Multi-stage Docker build
├── fly.toml                  ← Fly.io deployment
└── render.yaml               ← Render deployment
```

---

## 3. Core Architecture Patterns

### 3.1 Gateway-Centric Architecture

OpenClaw follows a **hub-and-spoke pattern** with the Gateway Server as the central hub:

```
                              ┌──────────────────────┐
                              │   Gateway Server     │
                              │  (server.impl.ts)    │
                              │                      │
  ┌─────────┐    WebSocket    │  ┌──────────────┐   │    ┌──────────────┐
  │ Channels │◄──────────────►│  │ Channel Mgr  │   │    │ Plugin       │
  │ (15+)    │    HTTP hooks  │  └──────────────┘   │    │ Registry     │
  └─────────┘                 │  ┌──────────────┐   │    └──────────────┘
                              │  │ Agent Runner  │   │    ┌──────────────┐
  ┌─────────┐    ACP/stdio    │  │ (Pi Embedded) │   │    │ Extension    │
  │ ACP     │◄──────────────►│  └──────────────┘   │    │ Loader       │
  │ Clients │                 │  ┌──────────────┐   │    └──────────────┘
  └─────────┘                 │  │ Hook Runner   │   │    ┌──────────────┐
                              │  └──────────────┘   │    │ Skill Pack   │
  ┌─────────┐    HTTP/WS      │  ┌──────────────┐   │    │ Manager      │
  │ Control │◄──────────────►│  │ Sub-Agent     │   │    └──────────────┘
  │ UI      │                 │  │ Registry      │   │
  └─────────┘                 │  └──────────────┘   │
                              └──────────────────────┘
```

**Kynes Equivalent**: The Ingress Worker + DomainOrchestratorDO is the Kynes version of this Gateway. But whereas OpenClaw runs one gateway per instance, Kynes runs one Worker with N Durable Objects.

### 3.2 Plugin-First Composition

Almost everything in OpenClaw is a plugin:
- **Channels** are plugins (WhatsApp, Telegram, etc.)
- **AI Providers** are plugins (OpenAI, Anthropic, Google, etc.)
- **Memory engines** are plugins (SQLite, LanceDB)
- **Speech providers** are plugins (ElevenLabs, etc.)
- **Skills** are runtime extensions (GitHub, Notion, coding-agent, etc.)
- **Hooks** are lifecycle interceptors (bundled, workspace, or plugin-sourced)

The `PluginRegistry` (in `plugins/registry.ts`) is the central registration surface:

```typescript
type PluginRegistry = {
  plugins:         PluginRecord[];              // Master plugin list
  tools:           PluginToolRegistration[];     // Agent tools
  hooks:           PluginHookRegistration[];     // Lifecycle hooks
  channels:        PluginChannelRegistration[];  // Messaging channels
  providers:       PluginProviderRegistration[]; // AI model providers
  speechProviders: PluginSpeechProviderRegistration[];
  gatewayHandlers: GatewayRequestHandlers;      // HTTP method handlers
  httpRoutes:      PluginHttpRouteRegistration[];// Custom HTTP routes
  cliRegistrars:   PluginCliRegistration[];      // CLI commands
  services:        PluginServiceRegistration[];  // Background services
  commands:        PluginCommandRegistration[];  // Interactive commands
};
```

**Kynes Equivalent**: The `PluginRegistry` maps directly to the `domain_registry` + `sub_agent_registry` in Kynes. Each domain's skill packs, tools, and sub-agents are registered in an analogous structure. The Kynes Marketplace is essentially an external PluginRegistry.

### 3.3 Configuration-Driven Behavior

OpenClaw uses Zod-validated YAML configuration with:
- **Env var substitution** (`${SOME_VAR}` in config values)
- **Runtime overrides** (CLI flags, env vars override config)
- **Config reload** (hot reload without restart)
- **Config includes** (split config across files)
- **Per-agent config** (multi-agent setups with `agents/` directories)

Config types cover ~30 domains: `types.agents.ts`, `types.channels.ts`, `types.gateway.ts`, `types.hooks.ts`, `types.memory.ts`, `types.models.ts`, `types.plugins.ts`, `types.sandbox.ts`, `types.secrets.ts`, `types.skills.ts`, `types.tools.ts`, etc.

**Kynes Equivalent**: Each tenant's configuration is a scoped subset of this config. The `buildTenantEnvVars()` function from `03-worker-runtime-design.md` is the Kynes equivalent of OpenClaw's config + env var injection.

---

## 4. The Gateway — Central Orchestration Engine

### 4.1 Gateway Server (`server.impl.ts`)

The Gateway is the system's nerve center. `startGatewayServer()` orchestrates:

1. **Config loading** — Read, validate, apply overrides, activate secrets
2. **Auth setup** — Token generation, rate limiters, device auth
3. **Plugin loading** — Discover and register all extensions, providers, channels
4. **Channel startup** — Initialize all configured messaging adapters
5. **Model catalog** — Load available AI models from all providers
6. **Subagent registry** — Initialize subagent tracking and persistence
7. **Health monitoring** — Channel health monitor, heartbeat runner
8. **Discovery** — Bonjour/mDNS for local network discovery
9. **HTTP/WS server** — Start listening for connections
10. **Cron service** — Scheduled task execution
11. **Config reloader** — Watch for config file changes

Key dependencies injected at startup:
```
loadConfig → applyConfigOverrides → prepareSecretsRuntimeSnapshot
→ loadGatewayPlugins → createChannelManager → loadGatewayModelCatalog
→ initSubagentRegistry → startGatewaySidecars → attachGatewayWsHandlers
→ startChannelHealthMonitor → startHeartbeatRunner → startGatewayDiscovery
```

### 4.2 Gateway Methods

The gateway exposes a WebSocket RPC API (`server-methods.ts`, `server-methods-list.ts`):
- `chat` — Send a message to an agent session
- `sessions.*` — Session CRUD, reset, listing
- `channels.*` — Channel status, management
- `config.*` — Runtime config operations
- `health` — Health check
- `models.*` — Model catalog access
- `nodes.*` — Connected node management
- `exec-approval.*` — Tool execution approval/deny

### 4.3 Channel Manager

`createChannelManager()` provides:
- Boot/shutdown lifecycle for all channel adapters
- Status tracking per channel
- Health monitoring (reconnect on failure)
- Channel-specific webhook/polling setup

---

## 5. Channel Abstraction Layer

### 5.1 Channel Plugin Interface

Every channel implements the `ChannelPlugin` interface:

```typescript
// Simplified from channels/plugins/types.ts + types.plugin.ts
interface ChannelPlugin {
  id: ChannelId;
  meta: ChannelMeta;
  
  // Lifecycle
  start(ctx: ChannelGatewayContext): Promise<void>;
  stop(): Promise<void>;
  
  // Message handling
  send(target: string, message: ReplyPayload): Promise<SendResult>;
  
  // Status
  getStatus(): ChannelStatusSnapshot;
  getAccountSnapshot?(): ChannelAccountSnapshot;
  
  // Setup
  configSchema?: ChannelConfigSchema;
  setupWizard?: ChannelSetupWizard;
}
```

### 5.2 Channel Registry

15+ built-in channels registered in `channels/registry.ts`:
- telegram, whatsapp, discord, slack, signal, imessage, irc, googlechat, line
- Plus extension channels: msteams, matrix, zalo, voice-call, bluebubbles, nostr, etc.

Each has metadata: `id`, `label`, `docsPath`, `blurb`, `systemImage`.

### 5.3 Channel Routing

```
Inbound message → Channel adapter → Channel routing →
  resolveAgentRoute(channel, accountId, peer) →
    → session key derivation →
      → agent dispatch
```

Session key format: `{agentId}:{channel}:{accountId}:{peerId}`

Binding rules (in `routing/bindings.ts`) determine which agent handles which conversation, with cascading specificity: peer → guild+roles → guild → team → account → channel → default.

**Kynes Equivalent**: This is exactly the pattern described in `03-worker-runtime-design.md` §5.4 "Ingress Routing Logic". OpenClaw routes `(channel, peer) → agent`. Kynes routes `(channel, tenantId) → (domain, orchestrator)`.

---

## 6. Plugin System — Extensibility Architecture

### 6.1 Extension Loading Pipeline

```
extensions/ directory scan → package.json discovery →
  plugin loader (loader.ts) → API surface creation →
    registration into PluginRegistry → runtime activation
```

Extensions are npm packages in `extensions/*`. Each exports a factory function that receives the `OpenClawPluginApi`:

```typescript
interface OpenClawPluginApi {
  registerChannel(plugin: ChannelPlugin): void;
  registerProvider(provider: ProviderPlugin): void;
  registerTool(factory: ToolFactory): void;
  registerHook(name: string, handler: HookHandler): void;
  registerHttpRoute(path: string, handler: HttpHandler): void;
  registerCommand(definition: CommandDefinition): void;
  registerService(service: ServiceDefinition): void;
  // ... more registration surfaces
}
```

### 6.2 Plugin SDK

The `plugin-sdk/` exports 25+ subpath modules for extension authors:
- `openclaw/plugin-sdk` — Core types
- `openclaw/plugin-sdk/channel-runtime` — Channel plugin utilities
- `openclaw/plugin-sdk/routing` — Routing helpers
- `openclaw/plugin-sdk/sandbox` — Sandbox utilities
- `openclaw/plugin-sdk/agent-runtime` — Agent runtime access
- `openclaw/plugin-sdk/security-runtime` — Security policy helpers

### 6.3 Provider Plugins

AI model providers follow a standardized interface:
- Auth workflow (API key, OAuth, token exchange)
- Model catalog (list available models with capabilities)
- Streaming chat completion
- Embeddings generation
- Usage tracking

65+ extensions in the repo include: openai, anthropic, google, ollama, mistral, together, nvidia, qwen-portal, byteplus, huggingface, etc.

**Kynes Equivalent**: The `domain_registry` + `sub_agent_registry` tables serve the same function as the PluginRegistry. Marketplace sub-agents are the Kynes equivalent of community plugins. The "no-code builder" creates custom plugins without code.

---

## 7. Agent Runtime & Sub-Agent Orchestration

### 7.1 Pi Embedded Runner

The core intelligence runs through `agents/pi-embedded-runner/`:

```
pi-embedded-runner.ts → runEmbeddedPiAgent()
  ├── resolve session & agent config
  ├── build system prompt (system-prompt.ts)
  ├── assemble tool catalog (tool-catalog.ts)
  ├── attach context engine
  ├── stream LLM response (pi-embedded-subscribe.ts)
  │   ├── handle text chunks → channel delivery
  │   ├── handle tool calls → tool execution (with approval gating)
  │   ├── handle compaction → context window management
  │   └── handle lifecycle events → status updates
  └── post-run cleanup
```

### 7.2 Sub-Agent System

OpenClaw has a full sub-agent orchestration system (`agents/subagent-*`):

```typescript
// subagent-registry.ts — Simplified
type SubagentRunRecord = {
  runId: string;
  childSessionKey: string;
  requesterSessionKey: string;
  controllerAgentId: string;
  status: 'pending' | 'running' | 'completed' | 'error' | 'killed';
  startedAt: number;
  outcome?: SubagentRunOutcome;
};
```

**Sub-agent lifecycle**:
1. Parent agent calls `spawn_subagent` tool
2. `subagent-spawn.ts` creates a new session with isolated workspace
3. Sub-agent runs independently with its own tool set, skills, and context
4. Parent tracks via `subagent-registry.ts` (Map-based, persisted to disk)
5. Completion announced back to parent via `subagent-announce.ts`
6. Depth limits enforced (`subagent-depth.ts`) — configurable max nesting

**Kynes Equivalent**: This is the **Orchestrator + Sub-Agent model** described in `03-worker-runtime-design.md` §6. OpenClaw's `parentSession → childSession` maps to Kynes' `DomainOrchestratorDO → WorkflowSubAgentDO`. The key difference: OpenClaw runs sub-agents in the same process (or sandboxed containers), while Kynes spawns separate Durable Objects.

### 7.3 Tool System

Tools are the agent's hands. OpenClaw's tool system includes:

```
Built-in tools (openclaw-tools.ts):
  ├── bash/shell execution (approval-gated)
  ├── file read/write/edit
  ├── web search
  ├── message sending (channel tools)
  ├── subagent spawn/steer/kill
  ├── session management
  └── camera/media capture

Plugin tools (plugin-sdk/):
  ├── GitHub operations
  ├── Notion operations
  ├── custom tool factories
  └── MCP bridge (mcporter)

Tool policy pipeline (tool-policy-pipeline.ts):
  ├── allowlist/denylist filtering
  ├── workspace-only path restrictions
  ├── approval gating for dangerous operations
  └── SSRF protection for URLs
```

**Kynes Equivalent**: Domain sub-agents get tools via skill packs. The `tools` field in `sub_agent_registry` controls which MCP tools each sub-agent can access. LangoPay payment tools are the highest-security tool category.

---

## 8. ACP — Agent Communication Protocol

### 8.1 Architecture

ACP (Agent Client Protocol) enables external clients to communicate with the Gateway:

```
External Client → stdio (ndjson) → ACP Server → Gateway Client → Gateway Server
                                        ↕
                                   Session Store
                                  (in-memory, 5K max)
```

```typescript
// acp/session.ts — Session management
type AcpSession = {
  sessionId: SessionId;
  sessionKey: string;
  cwd: string;
  createdAt: number;
  lastTouchedAt: number;
  abortController: AbortController | null;
  activeRunId: string | null;
};
```

The ACP translator (`translator.ts`) converts between ACP protocol events and Gateway events.

### 8.2 Kynes A2A Protocol Mapping

| ACP Concept | Kynes A2A Equivalent |
|---|---|
| ACP Session | A2A Task (with taskId) |
| ACP Server | A2A Agent Card + JSONRPC endpoint |
| ACP Event stream | A2A streaming SSE |
| Session rate limiting | A2A rate limiting per tenant |
| `abortController` | A2A task cancellation |

The key architectural insight: OpenClaw's ACP is **client-to-gateway** (external client talks to one agent). Kynes A2A is **agent-to-agent** (Orchestrator delegates to LangoPay). The protocol patterns are similar, but Kynes needs mutual authentication between agents, not just client auth.

---

## 9. Session & Routing Architecture

### 9.1 Session Key Resolution

```typescript
// routing/resolve-route.ts — Simplified
function resolveAgentRoute(input: ResolveAgentRouteInput): ResolvedAgentRoute {
  // 1. Check binding rules (peer → guild → team → account → channel → default)
  // 2. Derive session key: {agentId}:{channel}:{accountId}:{peerId}
  // 3. Return route with agent assignment
}
```

Session key hierarchy:
```
agentId:channel:accountId:peerId    ← most specific (DM with specific user)
agentId:channel:accountId           ← all conversations on an account
agentId:channel                     ← all conversations on a channel
agentId                             ← main session (all channels)
```

### 9.2 Session Storage

Sessions stored as JSON files on disk (not a database):
```
~/.openclaw/sessions/{agentId}/store.json
~/.openclaw/sessions/{agentId}/{sessionId}/transcript.json
```

**Kynes Equivalent**: Replace file-based storage with:
- **D1**: Session metadata, routing config
- **Durable Objects**: Active session state (in-memory during conversation)
- **R2**: Conversation transcripts, media files

### 9.3 Multi-Agent Routing

OpenClaw supports multiple agents with `agents/` directory:
```
agents/
  default/      ← default agent config
  coding/       ← coding-focused agent
  support/      ← support agent
```

Each agent has its own: system prompt, tool set, skills, model, and session scope.

**Kynes Equivalent**: Each domain's agent suite (`re.*`, `health.*`, `hospitality.*`) maps to OpenClaw's multi-agent directories. The `domain_registry` is the Kynes equivalent of the `agents/` directory.

---

## 10. Context Engine — Pluggable Memory

### 10.1 Interface

```typescript
interface ContextEngine {
  readonly info: ContextEngineInfo;
  
  bootstrap?(params: { sessionId, sessionKey, sessionFile }): Promise<BootstrapResult>;
  ingest(message: AgentMessage): Promise<IngestResult>;
  assemble(params: { sessionId, maxTokens }): Promise<AssembleResult>;
  compact?(params: { sessionId, reason }): Promise<CompactResult>;
  
  // Advanced capabilities
  search?(query: string): Promise<SearchResult[]>;
  prepareSubagentSpawn?(childSessionKey: string): Promise<SubagentSpawnPreparation>;
  onSubagentEnd?(childSessionKey: string, reason: SubagentEndReason): Promise<void>;
}
```

### 10.2 Memory System

The `memory/` module provides:
- **Embeddings**: OpenAI, Gemini, Mistral, Ollama, Voyage providers
- **Vector search**: SQLite-vec for local storage
- **Hybrid search**: Keyword + semantic retrieval
- **Temporal decay**: Recency-weighted scoring
- **Batch processing**: Bulk embedding with provider-specific chunking

**Kynes Equivalent**: Per-subscriber conversation context stored in D1 + R2, with optional embedding-based retrieval for long-running workflows (lease management, patient history).

---

## 11. Hooks System — Lifecycle Extensibility

### 11.1 Hook Contract

```typescript
type HookEntry = {
  hook: Hook;          // Identity (name, source, paths)
  frontmatter: Record<string, string>;  // Metadata from HOOK.md
  metadata: {
    events: string[];  // Which lifecycle events trigger this hook
    requires?: { bins?: string[]; env?: string[]; config?: string[] };
  };
};
```

### 11.2 Hook Events

Hooks can intercept:
- `session:start`, `session:end`
- `message:inbound`, `message:outbound`
- `command:new`
- `agent:start`, `agent:end`
- `tool:before`, `tool:after`
- `subagent:spawn`, `subagent:end`
- `gateway:start`, `gateway:stop`
- `compaction:*`

### 11.3 Hook Sources

1. **Bundled** — Ship with OpenClaw core
2. **Managed** — Installed via `openclaw hooks install`
3. **Workspace** — Per-workspace hooks in `.openclaw/hooks/`
4. **Plugin** — Registered by extensions

**Kynes Equivalent**: Hooks map to Kynes' webhook/event system for tenants. When a payment completes, an `onPaymentComplete` hook fires. When a subscriber onboards, `onSubscriberOnboard` fires. This enables tenant-specific automation without code changes.

---

## 12. Skills System

### 12.1 Skill Structure

Skills are directories with a `SKILL.md` manifest:
```
skills/
  github/
    SKILL.md          ← Skill description, constraints, tools
    scripts/          ← Executable scripts
    templates/        ← Prompt templates
```

55+ bundled skills: github, slack, notion, coding-agent, openai-image-gen, weather, trello, spotify, etc.

### 12.2 Skill Loading

```
Workspace scan → SKILL.md parsing → frontmatter extraction →
  tool/capability registration → system prompt injection
```

Skills are resolved per-agent, per-session. Different agents can have different skill sets.

**Kynes Equivalent**: Skill packs per domain. The `skill_packs` field in `domain_registry` and `sub_agent_registry` determines which skills each agent gets. LangoPay has `langopay-payment` skill. Real Estate has `document-generation`, `sms-reminder`, etc.

---

## 13. Security Architecture

### 13.1 Layers

```
Layer 1: Network — TLS, bind modes (loopback/LAN/tailnet)
Layer 2: Auth — Token-based + device pairing + rate limiting
Layer 3: Role-based — Method scopes per role (operator/viewer/assistant)
Layer 4: Tool policies — Allowlist/denylist, approval gating
Layer 5: Execution safety — Sandbox containers, path restrictions, SSRF protection
Layer 6: Audit — Security scanning, config auditing, dangerous flag detection
```

### 13.2 Key Security Modules

| Module | Purpose |
|---|---|
| `gateway/auth.ts` | Gateway token verification |
| `gateway/auth-rate-limit.ts` | Token brute-force prevention |
| `gateway/role-policy.ts` | Method access by role |
| `agents/tool-policy-pipeline.ts` | Tool execution gating |
| `agents/bash-tools.exec-runtime.ts` | Shell approval system |
| `plugin-sdk/ssrf-policy.ts` | SSRF protection for URLs |
| `security/audit.ts` | Config security scanning |
| `security/fix.ts` | Auto-fix dangerous configs |
| `infra/host-env-security.ts` | Host environment hardening |

### 13.3 Execution Approval

Tool execution (especially shell commands) goes through an approval pipeline:

```
Tool call → policy check (allowlist?) → 
  if dangerous: queue approval request → 
    wait for operator approve/deny →
      execute or reject
```

**Kynes Equivalent**: Kynes needs this for payment operations. M-Pesa STK Push is "dangerous" — requires approval-equivalent (amount verification, duplicate detection, subscriber confirmation). The approval pipeline pattern transfers directly.

---

## 14. Configuration System

### 14.1 Config Loading Chain

```
1. Read config file (YAML)
2. Apply config includes
3. Zod schema validation
4. Env var substitution (${VAR_NAME})
5. Apply legacy migrations
6. Apply runtime overrides (CLI flags, env)
7. Merge plugin auto-enable rules
8. Activate secrets runtime
```

### 14.2 Config Reload

The gateway watches config files and hot-reloads:
- Channel configurations
- Agent settings
- Model selections
- Plugin enable/disable
- Tool policies

Without restart. Config changes propagate to active sessions.

**Kynes Equivalent**: Tenant admin changes (enable/disable sub-agents, change model, adjust prompts) should hot-reload the tenant's DomainOrchestratorDO configuration via the admin API, not require a redeployment.

---

## 15. Request Flow — End-to-End Trace

### 15.1 Inbound Message Flow

```
1. WhatsApp sends webhook → Channel adapter receives message
2. Channel adapter normalizes → inbound envelope (sender, text, media)
3. Channel routing: resolveAgentRoute(channel, accountId, peer)
4. Session key derived: agentId:whatsapp:accountId:senderId
5. Agent event handler: createAgentEventHandler() dispatches
6. Pi Embedded Runner: runEmbeddedPiAgent()
   a. Load session history from context engine
   b. Assemble system prompt + tools + skills
   c. Call AI model (streaming)
   d. Process response chunks:
      - Text → buffer → send to channel
      - Tool call → execute tool → inject result → continue
      - Compaction → summarize if context too large
7. Session updated with new messages
8. Hooks fired: message:outbound
9. Reply delivered to WhatsApp via channel adapter
```

### 15.2 Sub-Agent Flow

```
1. Agent decides to spawn sub-agent (tool call: spawn_subagent)
2. subagent-spawn.ts creates child session
3. Child agent runs independently with own tools/skills
4. Parent polls or waits for completion
5. Completion announced via subagent-announce.ts
6. Parent processes sub-agent result and continues
```

**Kynes Equivalent Flow**:
```
1. WhatsApp webhook → Ingress Worker
2. Ingress routes: (phoneNumber → tenantChannelConfig → tenantId + domainId)
3. Ingress forwards to DomainOrchestratorDO.fetch()
4. Orchestrator: parse intent, resolve subscriber, pick sub-agent
5. Orchestrator: stub to WorkflowSubAgentDO or inline response
6. Sub-agent executes workflow (may call LangoPay via A2A)
7. Response flows back through Orchestrator → Channel adapter → WhatsApp
```

---

## 16. Pattern Translation: OpenClaw → Kynes MAP

### 16.1 Structural Mapping

| OpenClaw Component | File(s) | Kynes MAP Equivalent | Implementation |
|---|---|---|---|
| Gateway Server | `gateway/server.impl.ts` | Ingress Worker + DO coordination | Cloudflare Worker (Hono) |
| Channel adapters | `channels/`, `extensions/*-channel` | Channel adapters (WhatsApp, Telegram, USSD, Web) | Modular channel handlers in Worker |
| Channel registry | `channels/registry.ts` | `tenant_channels` D1 table | D1 + KV cache |
| Agent routing | `routing/resolve-route.ts` | Ingress routing logic | `(channelId → tenantId → domainId → orchestratorDO)` |
| Pi Embedded Runner | `agents/pi-embedded-runner/` | DomainOrchestratorDO agent logic | Cloudflare AI + Workers AI Gateway |
| Sub-agent registry | `agents/subagent-registry.ts` | `sub_agent_registry` D1 table + DO tracking | D1 + active DO map |
| Sub-agent spawn | `agents/subagent-spawn.ts` | `ensureSubAgent()` — find/create sub-agent DO | Durable Object stub creation |
| Plugin system | `plugins/registry.ts` | Domain Registry + Marketplace | D1 registry + R2 skill storage |
| Plugin SDK | `plugin-sdk/` | Kynes Developer API | REST API + SDK package |
| Skills | `skills/` | Skill packs per domain | R2 `skills/{domainId}/{skillName}/` |
| Hooks | `hooks/` | Tenant webhook system | Queues + webhook delivery |
| Context engine | `context-engine/` | Per-session context in DO state + D1 | DO transient state + D1 persistence |
| Memory/embeddings | `memory/` | Per-subscriber memory (optional) | Workers AI embeddings + D1 vectors |
| Config system | `config/` | Per-tenant config in D1 | `tenant_config` D1 table |
| Session storage | File-based JSON | D1 + DO + R2 | D1 metadata, DO active state, R2 transcripts |
| ACP protocol | `acp/` | A2A protocol (Google/LF spec) | JSON-RPC over HTTPS |
| Auth | `gateway/auth.ts` | CF Access JWT + tenant session tokens | JWT middleware on Worker |
| Secrets | `secrets/` | Per-tenant secrets in encrypted KV | KV with per-tenant encryption |
| Execution sandbox | `agents/sandbox/` | Not needed (DO isolation is the sandbox) | Natural CF isolation |
| Process management | `process/` | Not needed (DOs are managed by CF) | CF manages DO lifecycle |

### 16.2 Key Differences

| Aspect | OpenClaw | Kynes MAP |
|---|---|---|
| **Tenancy** | Single-tenant (one operator) | Multi-tenant (N SME businesses) |
| **Deployment** | Self-hosted Node.js process | Cloudflare Workers + Durable Objects (serverless) |
| **State management** | File system + in-memory Maps | D1 (SQL) + DO (transient) + R2 (blobs) + KV (cache) |
| **Process model** | Single Node.js process, concurrent sessions | Distributed: 1 Worker, N DOs, each DO is isolated |
| **Agent execution** | Embedded in gateway process | Each DO runs its own agent logic |
| **Sub-agent comms** | In-process function calls | DO-to-DO communication (stub.fetch()) |
| **Inter-agent protocol** | ACP (stdio-based) | A2A (HTTPS JSON-RPC) |
| **Scaling model** | Vertical (bigger server) | Horizontal (CF auto-scales DOs worldwide) |
| **Config** | YAML files + env vars | D1 tables + KV cache + env vars via wrangler secrets |

### 16.3 What to Reuse Directly

1. **Channel abstraction pattern** — The `ChannelPlugin` interface is exactly right. Build WhatsApp, Telegram, USSD, Web adapters following this contract.

2. **Session key derivation** — `{agentId}:{channel}:{accountId}:{peerId}` → `{tenantId}:{domainId}:{channel}:{subscriberId}`

3. **Plugin registration model** — The `PluginRegistry` with typed registration surfaces (tools, hooks, channels, providers) is production-proven.

4. **Hook lifecycle events** — The event list (`session:start`, `message:inbound`, `tool:before`, etc.) maps perfectly to Kynes tenant webhooks.

5. **Tool policy pipeline** — Allowlist/denylist + approval gating. Reuse for LangoPay payment operations.

6. **Context engine interface** — The `ContextEngine` contract (`bootstrap`, `ingest`, `assemble`, `compact`) is the right abstraction for per-session context.

7. **Sub-agent lifecycle** — `spawn → track → announce completion → cleanup` is the exact pattern for Kynes' Orchestrator → Sub-Agent model.

8. **Security layers** — Rate limiting, role-based method scopes, SSRF protection, audit scanning.

### 16.4 What NOT to Reuse

1. **File-based session storage** — Replace with D1/DO/R2
2. **Single-process gateway** — Replace with distributed Worker + DOs
3. **CLI-centric UX** — Replace with web admin portal
4. **Self-hosted deployment** — Replace with Cloudflare serverless
5. **ACP protocol** — Replace with A2A for inter-agent, keep HTTP API for client access
6. **In-memory plugin state** — Replace with D1-backed registry

---

## 17. Reusable Blueprint Template

### 17.1 Project Structure (Kynes MAP)

```
kynes-map/
├── wrangler.jsonc                    ← CF Worker bindings (DOs, D1, KV, R2, Queues)
├── package.json                      ← Monorepo root
├── pnpm-workspace.yaml
│
├── src/
│   ├── index.ts                      ← Worker entry point (Hono)
│   │
│   ├── ingress/                      ← ★ Ingress routing (≈ OpenClaw gateway/)
│   │   ├── router.ts                 ← Route: channelId → tenantId → domainId
│   │   ├── channel-adapters/         ← WhatsApp, Telegram, USSD, Web
│   │   │   ├── types.ts             ← ChannelAdapter interface (≈ ChannelPlugin)
│   │   │   ├── whatsapp.ts
│   │   │   ├── telegram.ts
│   │   │   ├── ussd.ts
│   │   │   └── web.ts
│   │   └── middleware/               ← Auth, rate limit, tenant resolution
│   │       ├── auth.ts              ← CF Access JWT + subscriber tokens
│   │       ├── rate-limit.ts
│   │       └── tenant-resolver.ts   ← (channelId → tenantConfig) lookup
│   │
│   ├── orchestrator/                 ← ★ Domain Orchestrator DO (≈ OpenClaw agents/)
│   │   ├── do.ts                     ← DomainOrchestratorDO class
│   │   ├── intent-router.ts          ← NLP intent → sub-agent mapping
│   │   ├── sub-agent-manager.ts      ← Sub-agent lifecycle (≈ subagent-registry)
│   │   ├── context.ts                ← Session context (≈ context-engine)
│   │   └── system-prompt.ts          ← Dynamic system prompt assembly
│   │
│   ├── sub-agents/                   ← ★ Workflow Sub-Agent DOs
│   │   ├── do.ts                     ← WorkflowSubAgentDO class
│   │   ├── lifecycle.ts              ← Run state machine (≈ run-state-machine)
│   │   └── tool-runner.ts            ← Tool execution with policy
│   │
│   ├── langopay/                     ← ★ LangoPay A2A integration
│   │   ├── a2a-client.ts             ← A2A protocol client
│   │   ├── payment-tools.ts          ← M-Pesa STK Push, B2C, etc.
│   │   └── approval-pipeline.ts      ← Payment approval (≈ exec-approvals)
│   │
│   ├── registry/                     ← ★ Domain & Sub-Agent Registry (≈ plugins/)
│   │   ├── domain-registry.ts        ← D1 domain_registry CRUD
│   │   ├── sub-agent-registry.ts     ← D1 sub_agent_registry CRUD
│   │   ├── tenant-config.ts          ← Per-tenant configuration
│   │   └── marketplace.ts            ← Marketplace listing & install
│   │
│   ├── skills/                       ← ★ Skill Pack System (≈ skills/)
│   │   ├── loader.ts                 ← Load skill packs from R2
│   │   ├── types.ts                  ← Skill manifest interface
│   │   └── builtins/                 ← Bundled skill packs
│   │       ├── langopay-payment/
│   │       ├── document-generation/
│   │       ├── sms-reminder/
│   │       └── subscriber-management/
│   │
│   ├── hooks/                        ← ★ Tenant Webhook System (≈ hooks/)
│   │   ├── types.ts                  ← Hook event definitions
│   │   ├── dispatcher.ts             ← Queue-based webhook delivery
│   │   └── events.ts                 ← Standard lifecycle events
│   │
│   ├── admin/                        ← ★ Tenant Admin API (≈ Control UI)
│   │   ├── routes.ts                 ← Admin CRUD endpoints
│   │   ├── auth.ts                   ← CF Access-protected admin auth
│   │   └── dashboard.ts             ← Admin portal serving
│   │
│   ├── auth/                         ← ★ Auth System (≈ gateway/auth*)
│   │   ├── jwt.ts                    ← JWT verification (CF Access)
│   │   ├── subscriber-session.ts     ← T3 session tokens
│   │   ├── a2a-auth.ts              ← Inter-agent authentication
│   │   └── rate-limit.ts            ← Per-tenant rate limiting
│   │
│   ├── storage/                      ← ★ Data Layer (replaces file-based)
│   │   ├── d1/                       ← D1 schemas & queries
│   │   │   ├── platform.sql         ← Platform DB schema
│   │   │   ├── domain-template.sql  ← Per-domain DB schema template
│   │   │   └── queries/             ← Typed query functions
│   │   ├── kv/                       ← KV cache layer
│   │   ├── r2/                       ← R2 blob storage
│   │   └── do-state/                ← DO transient state helpers
│   │
│   └── shared/                       ← Shared utilities
│       ├── logging.ts
│       ├── errors.ts
│       └── env.ts
│
├── skills/                           ← Skill pack definitions (R2-synced)
├── test/                             ← Test suites
├── migrations/                       ← D1 migration files
└── docs/                             ← Architecture docs
```

### 17.2 Core Interface Contracts

```typescript
// ═══════════════════════════════════════════════════════
// Channel Adapter (from OpenClaw ChannelPlugin)
// ═══════════════════════════════════════════════════════
interface ChannelAdapter {
  id: string;            // 'whatsapp' | 'telegram' | 'ussd' | 'web'
  
  parseInbound(request: Request): Promise<InboundMessage>;
  sendOutbound(target: ChannelTarget, message: OutboundMessage): Promise<SendResult>;
  verifyWebhook(request: Request, secret: string): Promise<boolean>;
}

// ═══════════════════════════════════════════════════════
// Domain Orchestrator DO (from OpenClaw Agent Runtime + Gateway)
// ═══════════════════════════════════════════════════════
class DomainOrchestratorDO implements DurableObject {
  // State
  private tenantId: string;
  private domainId: string;
  private subscriberId: string;
  private sessionContext: SessionContext;
  
  async fetch(request: Request): Promise<Response> {
    // 1. Parse message from Ingress Worker
    // 2. Resolve subscriber identity
    // 3. Load/resume session context
    // 4. Parse intent (NLP or command)
    // 5. Route to sub-agent or respond inline
    // 6. Return response
  }
  
  async ensureSubAgent(intent: ResolvedIntent): Promise<SubAgentHandle> {
    // Pattern from OpenClaw subagent-spawn.ts
    // 1. Check if sub-agent DO already active for this workflow
    // 2. If yes: return existing stub
    // 3. If no: create new WorkflowSubAgentDO stub
    // 4. Track in sub-agent registry
  }
}

// ═══════════════════════════════════════════════════════
// Workflow Sub-Agent DO (from OpenClaw Pi Embedded Runner)
// ═══════════════════════════════════════════════════════
class WorkflowSubAgentDO implements DurableObject {
  async fetch(request: Request): Promise<Response> {
    // 1. Parse instruction from Orchestrator
    // 2. Load skill pack + tools
    // 3. Execute workflow step(s)
    // 4. If payment needed: call LangoPay via A2A
    // 5. Return result to Orchestrator
  }
}

// ═══════════════════════════════════════════════════════
// Sub-Agent Registry (from OpenClaw subagent-registry.ts)
// ═══════════════════════════════════════════════════════
interface SubAgentManager {
  spawn(params: SpawnParams): Promise<SubAgentHandle>;
  getActive(subscriberId: string): SubAgentHandle[];
  complete(runId: string, result: SubAgentResult): Promise<void>;
  cleanup(staleThresholdMs: number): Promise<number>;
}

// ═══════════════════════════════════════════════════════
// Context Engine (from OpenClaw context-engine/types.ts)
// ═══════════════════════════════════════════════════════
interface SessionContext {
  ingest(message: ConversationMessage): Promise<void>;
  assemble(maxTokens: number): Promise<ConversationMessage[]>;
  compact?(): Promise<void>;
  getSubscriberProfile(): Promise<SubscriberProfile>;
}

// ═══════════════════════════════════════════════════════
// Skill Pack (from OpenClaw skills/)
// ═══════════════════════════════════════════════════════
interface SkillPack {
  id: string;              // 'langopay-payment'
  name: string;
  description: string;
  tools: ToolDefinition[];
  systemPromptAddition?: string;
  constraints?: string[];  // e.g., "never expose raw M-Pesa API keys"
}

// ═══════════════════════════════════════════════════════
// Hook Event System (from OpenClaw hooks/)
// ═══════════════════════════════════════════════════════
type KynesHookEvent =
  | 'subscriber:onboard'
  | 'subscriber:message'
  | 'payment:initiated'
  | 'payment:completed'
  | 'payment:failed'
  | 'workflow:started'
  | 'workflow:completed'
  | 'agent:escalation'
  | 'tenant:config:changed';
```

### 17.3 Wrangler Configuration Template

```jsonc
// wrangler.jsonc — Kynes MAP
{
  "name": "kynes-map",
  "main": "src/index.ts",
  "compatibility_date": "2025-07-01",
  
  "durable_objects": {
    "bindings": [
      { "name": "DOMAIN_ORCHESTRATOR", "class_name": "DomainOrchestratorDO" },
      { "name": "WORKFLOW_SUB_AGENT", "class_name": "WorkflowSubAgentDO" },
      { "name": "KYNES_INTERNAL_AGENT", "class_name": "KynesInternalAgentDO" }
    ]
  },
  
  "d1_databases": [
    { "binding": "PLATFORM_DB", "database_name": "kynes-platform" }
    // Per-domain DBs added dynamically or via separate wrangler configs
  ],
  
  "kv_namespaces": [
    { "binding": "CACHE_KV", "id": "..." },
    { "binding": "SESSION_KV", "id": "..." }
  ],
  
  "r2_buckets": [
    { "binding": "PLATFORM_R2", "bucket_name": "kynes-platform" }
  ],
  
  "queues": {
    "producers": [
      { "binding": "WEBHOOK_QUEUE", "queue": "kynes-webhooks" },
      { "binding": "ANALYTICS_QUEUE", "queue": "kynes-analytics" }
    ],
    "consumers": [
      { "queue": "kynes-webhooks", "max_batch_size": 10 },
      { "queue": "kynes-analytics", "max_batch_size": 50 }
    ]
  },
  
  "ai": { "binding": "AI" },
  
  "observability": { "enabled": true }
}
```

---

## 18. Improvements & Optimizations for Kynes Rebuild

### 18.1 Architecture Improvements Over OpenClaw

| Area | OpenClaw Limitation | Kynes Improvement |
|---|---|---|
| **Tenancy** | Single-tenant, single config | Multi-tenant from day one — every data path indexed by tenantId |
| **State** | File-based JSON (fragile, no HA) | D1 (durable, SQLite-backed) + DO (consistent, replicated) |
| **Deployment** | Self-hosted, manual Docker | Cloudflare serverless (zero-ops, auto-scale worldwide) |
| **Agent isolation** | Same process, shared memory | Durable Object isolation (memory + CPU per DO) |
| **Protocol** | Custom ACP (stdio-based) | Standards-based A2A (Google/LF spec, HTTPS JSON-RPC) |
| **Config** | YAML files on disk | D1-backed config with admin API and hot-reload via DO alarm |
| **Scaling** | Vertical only (bigger server) | Horizontal (CF deploys DOs to nearest edge PoP) |
| **Channel onboarding** | CLI wizard | Web admin portal with guided setup |
| **Observability** | Console logging + tail | CF Logpush + structured events + analytics queue |

### 18.2 Specific Optimizations

1. **Use DO Alarms for scheduled workflows** — Replace OpenClaw's `setInterval`-based cron with DO alarms. Each `WorkflowSubAgentDO` that needs a scheduled step (e.g., rent reminder) sets a DO alarm. Zero polling cost.

2. **KV-cache the domain registry** — Domain and sub-agent registries are read on every request. Cache in KV with 60s TTL instead of D1 query per request.

3. **Queue-based webhook delivery** — OpenClaw fires hooks synchronously in the request path. Use CF Queues for async webhook delivery to tenant endpoints. Retry with backoff.

4. **Batch embedding via Workers AI** — Instead of calling external embedding APIs per-message, use Workers AI for tenant-local embedding generation. Lower latency, no egress cost.

5. **R2 lifecycle rules** — Auto-expire conversation transcripts older than tenant's retention policy (configurable: 30/90/365 days).

6. **Smart DO routing** — Use location hints for DOs to co-locate Orchestrator + Sub-Agent DOs in the same region as the tenant's primary subscriber base (East Africa → Nairobi PoP).

7. **Edge-first NLP** — Run intent classification on Workers AI at the edge instead of making a round-trip to a central AI provider. Fall back to Claude/GPT for complex disambiguation.

8. **Typed A2A contracts** — Use Zod schemas (pattern from OpenClaw config) for A2A message validation. Catch malformed inter-agent messages before execution.

### 18.3 Security Improvements

1. **Payment-grade tool approval** — Extend OpenClaw's `exec-approval` pattern with:
   - Amount threshold gating (auto-approve < KES 500, require confirmation > KES 500)
   - Duplicate detection window (same subscriber + amount + recipient within 5 min)
   - Velocity checks (max N transactions per subscriber per day)

2. **Tenant data isolation** — Beyond OpenClaw's session isolation:
   - Separate D1 databases per domain (not just per tenant)
   - R2 paths prefixed with `tenants/{tenantId}/`
   - KV keys prefixed with `t:{tenantId}:`
   - DO names include tenantId (natural CF isolation)

3. **Subscriber session tokens** — JWT with: `{ sub: subscriberId, tenant: tenantId, domain: domainId, roles: [...], exp: ... }`. More granular than OpenClaw's gateway token.

4. **Audit trail** — Every payment operation, config change, and admin action logged to D1 `audit_log` table with: actor, action, resource, timestamp, metadata.

---

## 19. Architecture Decision Records

### ADR-1: Adopt Plugin Registry Pattern from OpenClaw

**Decision**: Use OpenClaw's `PluginRegistry` pattern for Kynes' domain/sub-agent registration.
**Rationale**: Production-proven pattern with typed registration surfaces. The plugin SDK concept directly maps to Kynes' Developer API.
**Consequence**: Domain registration, marketplace installs, and custom sub-agents all flow through a unified registry interface.

### ADR-2: Replace File Storage with CF Primitives

**Decision**: Replace all file-based storage (sessions, config, transcripts) with D1 + DO state + R2.
**Rationale**: OpenClaw's file-based approach doesn't survive container restarts or scale horizontally. CF primitives provide durability, consistency, and global distribution.
**Consequence**: No file system dependency. All state is durable across deploys.

### ADR-3: A2A over ACP for Inter-Agent Communication

**Decision**: Use Google/Linux Foundation A2A protocol instead of OpenClaw's ACP.
**Rationale**: A2A is an open standard with mutual authentication, task lifecycle management, and streaming support. It's designed for agent-to-agent (not just client-to-agent).
**Consequence**: LangoPay becomes a standards-compliant A2A service discoverable by any A2A client.

### ADR-4: Retain Channel Adapter Interface

**Decision**: Adopt OpenClaw's `ChannelPlugin` interface pattern for Kynes channel adapters.
**Rationale**: Battle-tested across 15+ channels. The contract (start/stop/send/status) is exactly right.
**Consequence**: Adding new channels (e.g., USSD) follows the same plugin pattern.

### ADR-5: DO-per-Conversation over Single Gateway

**Decision**: Use one DomainOrchestratorDO per (tenant × domain × subscriber) instead of a single gateway.
**Rationale**: Natural tenant isolation, automatic scaling, conversation state co-located with compute.
**Consequence**: No shared in-memory state between conversations. Each DO is independently scalable.

### ADR-6: Queue-Based Hooks over Synchronous Hooks

**Decision**: Deliver tenant webhook events via CF Queues instead of synchronous hook execution.
**Rationale**: OpenClaw's synchronous hooks block the request path. Queues provide retry, at-least-once delivery, and don't impact response latency.
**Consequence**: Webhook delivery is eventually consistent (< 1s typical) but never blocks agent response.

---

*End of Architecture Analysis*
