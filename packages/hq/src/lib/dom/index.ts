// Stub: DOM helpers (original module removed)

/** Check if a scrollable element is near the bottom. */
export function isNearBottom(el: { scrollTop: number; scrollHeight: number; clientHeight: number } | null, threshold = 100): boolean {
  if (!el) return true;
  return el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
}

/** Create a requestAnimationFrame batcher for DOM updates. */
export function createRafBatcher() {
  let pending: (() => void)[] = [];
  let rafId: number | null = null;

  const flush = () => {
    const batch = pending;
    pending = [];
    rafId = null;
    for (const fn of batch) fn();
  };

  return {
    schedule(fn: () => void) {
      pending.push(fn);
      if (rafId === null) {
        rafId = requestAnimationFrame(flush);
      }
    },
    cancel() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      pending = [];
    },
  };
}
