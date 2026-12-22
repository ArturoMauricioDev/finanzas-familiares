/**
 * User-timing marks for the movement wizard (spec 004, T171).
 *
 * Marks are optional instrumentation: browsers without `performance.mark`
 * (or tests with a stubbed performance) simply skip them.
 */
export function mark(name: string): void {
  if (typeof performance === "undefined" || typeof performance.mark !== "function") return;
  try {
    performance.mark(name);
  } catch {
    // Instrumentation must never affect the flow.
  }
}
