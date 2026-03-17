/** Generate a correlation ID for request tracing. */
export function generateCorrelationId(): string {
  const ts = Date.now();
  const rand = crypto.randomUUID().slice(0, 8);
  return `kynes_${ts}_${rand}`;
}

/** Generate a typed entity ID with prefix. */
export function generateEntityId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
}
