/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Deployed worker base URL, e.g. https://concierge-ai.pmutua.workers.dev */
  readonly VITE_API_URL?: string;
  /** Event bridge SSE URL, e.g. https://event-bridge.pmutua.workers.dev */
  readonly VITE_EVENT_BRIDGE_URL?: string;
  /** Event bridge auth token */
  readonly VITE_EVENT_BRIDGE_TOKEN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
