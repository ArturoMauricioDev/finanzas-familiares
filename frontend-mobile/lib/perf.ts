/**
 * User-timing marks for the movement wizard (spec 004, T171).
 *
 * React Native/Hermes may expose `performance.mark` depending on the runtime;
 * when it is absent (Jest, older engines) the call is a no-op.
 */
export function mark(name: string): void {
  const perf = (
    globalThis as {
      performance?: { mark?: (markName: string) => void };
    }
  ).performance;
  if (!perf || typeof perf.mark !== "function") return;
  try {
    perf.mark(name);
  } catch {
    // Instrumentation must never affect the flow.
  }
}
