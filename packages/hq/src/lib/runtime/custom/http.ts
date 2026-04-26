// =============================================================================
// Stub: Custom runtime HTTP probe
//
// The original custom runtime HTTP client has been removed.
// This stub satisfies imports so the gateway code compiles.
// =============================================================================

/** No-op probe — always resolves. Kynes uses SSE, not custom HTTP runtimes. */
export async function probeCustomRuntime(_url: string): Promise<void> {}
