import os from "node:os";
import path from "node:path";

/**
 * Resolves the base state directory for Kynes HQ local file stores.
 */
export const resolveStateDir = (): string => {
  const explicit = process.env.KYNES_HQ_STATE_DIR?.trim();
  if (explicit) return explicit;
  return path.join(os.homedir(), ".kynes-hq");
};
