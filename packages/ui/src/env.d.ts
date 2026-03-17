/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_COPILOTKIT_PUBLIC_API_KEY?: string;
  readonly VITE_COPILOTKIT_PUBLIC_LICENSE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
