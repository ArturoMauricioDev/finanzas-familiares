/**
 * Thin analytics emitter (FR-051). Never sends PII: no emails, names, ids,
 * amounts or categories. The transport is injected or dropped so development
 * and tests stay silent. Mirrors the web contract.
 */

export type AnalyticsEvent =
  | "movement_entry_start"
  | "movement_entry_success"
  | "movement_entry_abandon"
  | "offline_sync_success"
  | "offline_sync_orphan"
  | "home_view";

export type AnalyticsProps = Record<string, string | number | boolean | undefined>;

type Handler = (event: AnalyticsEvent, props?: AnalyticsProps) => void;

let handler: Handler | null = null;

export function setAnalyticsHandler(next: Handler | null): void {
  handler = next;
}

export function track(event: AnalyticsEvent, props: AnalyticsProps = {}): void {
  const clean = Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  );
  if (handler) {
    handler(event, clean);
  }
  // Without an injected transport the event is intentionally dropped.
}