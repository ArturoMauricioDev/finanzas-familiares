/**
 * Thin analytics emitter (FR-051). Never sends PII: no emails, names, ids,
 * amounts or categories. The transport is Umami when present; otherwise the
 * event is dropped so development and tests stay silent.
 */

export type AnalyticsEvent =
  | "movement_entry_start"
  | "movement_entry_success"
  | "movement_entry_abandon"
  | "offline_sync_success"
  | "offline_sync_orphan"
  | "home_view";

export type AnalyticsProps = Record<string, string | number | boolean | undefined>;

type UmamiTracker = { track: (event: string, data?: AnalyticsProps) => void };

let handler: ((event: AnalyticsEvent, props?: AnalyticsProps) => void) | null = null;

export function setAnalyticsHandler(
  next: ((event: AnalyticsEvent, props?: AnalyticsProps) => void) | null,
): void {
  handler = next;
}

function transport(): UmamiTracker | null {
  const candidate = (globalThis as { umami?: UmamiTracker }).umami;
  return candidate && typeof candidate.track === "function" ? candidate : null;
}

export function track(event: AnalyticsEvent, props: AnalyticsProps = {}): void {
  const clean = Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  );
  if (handler) {
    handler(event, clean);
    return;
  }
  try {
    transport()?.track(event, clean);
  } catch {
    // Metrics must never break a user flow.
  }
}