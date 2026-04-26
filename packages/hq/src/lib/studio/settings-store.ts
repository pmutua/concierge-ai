import fs from "node:fs";
import path from "node:path";

import { resolveStateDir } from "@/lib/clawdbot/paths";
import {
  defaultStudioSettings,
  mergeStudioSettings,
  normalizeStudioSettings,
  type StudioGatewayAdapterType,
  type StudioGatewaySettings,
  type StudioSettings,
  type StudioSettingsPatch,
} from "@/lib/studio/settings";

// Studio settings are intentionally stored as a local JSON file for a single-user workflow.
// That includes gateway connection details, so treat the state directory as plaintext secret
// storage and document any changes to this threat model in README.md and SECURITY.md.
const SETTINGS_DIRNAME = "kynes-hq";
const SETTINGS_FILENAME = "settings.json";

export const resolveStudioSettingsPath = () =>
  path.join(resolveStateDir(), SETTINGS_DIRNAME, SETTINGS_FILENAME);

const normalizeAdapterType = (value: string | undefined): StudioGatewayAdapterType | null => {
  const normalized = value?.trim().toLowerCase();
  if (
    normalized === "kynes" ||
    normalized === "demo" ||
    normalized === "local" ||
    normalized === "custom"
  ) {
    return normalized;
  }
  return null;
};

export const loadLocalGatewayDefaults = (): StudioGatewaySettings | null => {
  // Kynes HQ: read bridge URL + token from env vars so the event bridge
  // SSE connection can authenticate without requiring manual Studio config.
  const url = process.env.CLAW3D_GATEWAY_URL || process.env.NEXT_PUBLIC_GATEWAY_URL || "";
  const token = process.env.CLAW3D_GATEWAY_TOKEN || "";
  const adapterRaw = process.env.CLAW3D_GATEWAY_ADAPTER_TYPE;
  const adapterType = normalizeAdapterType(adapterRaw) ?? "kynes";
  if (!url) return null;
  return { url, token, adapterType };
};

export const loadStudioSettings = (): StudioSettings => {
  const settingsPath = resolveStudioSettingsPath();
  if (!fs.existsSync(settingsPath)) {
    const defaults = defaultStudioSettings();
    const gateway = loadLocalGatewayDefaults();
    return gateway ? { ...defaults, gateway } : defaults;
  }
  const raw = fs.readFileSync(settingsPath, "utf8");
  const parsed = JSON.parse(raw) as unknown;
  const settings = normalizeStudioSettings(parsed);
  if (!settings.gateway?.token) {
    const gateway = loadLocalGatewayDefaults();
    if (gateway) {
      return {
        ...settings,
        gateway: settings.gateway?.url?.trim()
          ? {
              url: settings.gateway.url.trim(),
              token: gateway.token,
              adapterType: settings.gateway.adapterType,
            }
          : gateway,
      };
    }
  }
  return settings;
};

export const saveStudioSettings = (next: StudioSettings) => {
  const settingsPath = resolveStudioSettingsPath();
  const dir = path.dirname(settingsPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(settingsPath, JSON.stringify(next, null, 2), "utf8");
};

export const applyStudioSettingsPatch = (patch: StudioSettingsPatch): StudioSettings => {
  const current = loadStudioSettings();
  const next = mergeStudioSettings(current, patch);
  saveStudioSettings(next);
  return next;
};
