/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Deployed worker base URL, e.g. https://kynes-map.xxx.workers.dev */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
