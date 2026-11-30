/** Local-date helpers for the finance screens (ISO `YYYY-MM-DD` and `YYYY-MM`). */

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function todayISO(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function currentPeriod(now: Date = new Date()): string {
  return todayISO(now).slice(0, 7);
}

export function parseISODate(value: string): Date {
  const [year, month, day] = value.split("-").map((part) => Number.parseInt(part, 10));
  return new Date(year || 1970, (month || 1) - 1, day || 1);
}

/** ISO dates sort lexicographically, so a plain string comparison is enough. */
export function isFutureDate(value: string, now: Date = new Date()): boolean {
  return value > todayISO(now);
}

export function formatPeriodLabel(period: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
    parseISODate(`${period}-01`),
  );
}

export function formatShortDate(value: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parseISODate(value));
}

export function formatDayHeading(value: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(parseISODate(value));
}

export function formatFullDate(value: string | Date, locale: string): string {
  const date = typeof value === "string" ? parseISODate(value) : value;
  return new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(date);
}

export interface CalendarCell {
  iso: string | null;
  day: number | null;
}

/** Builds a Sunday-first month matrix for the given 0-based month. */
export function buildMonthMatrix(year: number, month: number): CalendarCell[] {
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: CalendarCell[] = [];
  for (let index = 0; index < firstWeekday; index += 1) {
    cells.push({ iso: null, day: null });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ iso: `${year}-${pad(month + 1)}-${pad(day)}`, day });
  }
  return cells;
}

export function weekdayLabels(locale: string): string[] {
  return Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: "short" }).format(new Date(2024, 0, 7 + index)),
  );
}