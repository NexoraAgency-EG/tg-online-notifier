export interface QuietHoursWindow {
  startMinutes: number;
  endMinutes: number;
  raw: string;
}

export type QuietHoursMode = "silent" | "mute";

const QUIET_HOURS_RE = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/;
const OFFSET_RE = /^(?:UTC)?([+-])(\d{1,2})(?::?(\d{2}))?$/i;

function parseHhMm(hoursStr: string, minsStr: string): number {
  const hours = Number(hoursStr);
  const mins = Number(minsStr);
  if (!Number.isInteger(hours) || !Number.isInteger(mins) || hours < 0 || hours > 23 || mins < 0 || mins > 59) {
    throw new Error(`Invalid HH:MM time: ${hoursStr}:${minsStr}`);
  }
  return hours * 60 + mins;
}

/**
 * Parses a quiet hours range such as "01:00-08:00" or "23:30-06:30".
 */
export function parseQuietHours(raw: string | undefined): QuietHoursWindow | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return null;
  }
  const match = QUIET_HOURS_RE.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid QUIET_HOURS format ${JSON.stringify(raw)}. Expected HH:MM-HH:MM (e.g. 01:00-08:00).`);
  }
  const startMinutes = parseHhMm(match[1], match[2]);
  const endMinutes = parseHhMm(match[3], match[4]);
  if (startMinutes === endMinutes) {
    throw new Error("QUIET_HOURS start and end times cannot be identical.");
  }
  return { startMinutes, endMinutes, raw: trimmed };
}

export function parseQuietHoursMode(raw: string | undefined): QuietHoursMode {
  const normalized = (raw ?? "silent").trim().toLowerCase() || "silent";
  if (normalized === "silent" || normalized === "mute") {
    return normalized;
  }
  throw new Error(`Invalid QUIET_HOURS_MODE ${JSON.stringify(raw)}. Use "silent" or "mute".`);
}

export function parseDailyTime(raw: string | undefined, defaultValue = "23:55"): number {
  const value = (raw ?? "").trim() || defaultValue;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) {
    throw new Error(`Invalid DAILY_SUMMARY_TIME ${JSON.stringify(raw)}. Expected HH:MM (e.g. 23:55).`);
  }
  return parseHhMm(match[1], match[2]);
}

/**
 * Returns local date key (YYYY-MM-DD) and minutes since midnight for a given timezone.
 */
export function getLocalTimeParts(
  date: Date,
  timezone: string
): { dateKey: string; minutesOfDay: number } {
  const tz = timezone.trim() || "UTC";
  if (tz.toUpperCase() === "UTC") {
    return {
      dateKey: date.toISOString().slice(0, 10),
      minutesOfDay: date.getUTCHours() * 60 + date.getUTCMinutes(),
    };
  }

  const offsetMatch = OFFSET_RE.exec(tz);
  if (offsetMatch) {
    const sign = offsetMatch[1] === "+" ? 1 : -1;
    const hours = Number(offsetMatch[2]);
    const mins = Number(offsetMatch[3] ?? "0");
    const shifted = new Date(date.getTime() + sign * (hours * 60 + mins) * 60_000);
    return {
      dateKey: shifted.toISOString().slice(0, 10),
      minutesOfDay: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
    };
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map = new Map<string, string>();
  for (const p of parts) {
    map.set(p.type, p.value);
  }
  const hour = Number(map.get("hour") ?? "0") % 24;
  const minute = Number(map.get("minute") ?? "0");
  const dateKey = `${map.get("year")}-${map.get("month")}-${map.get("day")}`;
  return { dateKey, minutesOfDay: hour * 60 + minute };
}

/**
 * Returns true if the given timestamp falls inside the configured quiet hours window.
 */
export function isWithinQuietHours(
  date: Date,
  window: QuietHoursWindow | null,
  timezone: string
): boolean {
  if (!window) {
    return false;
  }
  const { minutesOfDay } = getLocalTimeParts(date, timezone);
  if (window.startMinutes < window.endMinutes) {
    return minutesOfDay >= window.startMinutes && minutesOfDay < window.endMinutes;
  }
  // Overnight window, e.g. 23:00-07:00
  return minutesOfDay >= window.startMinutes || minutesOfDay < window.endMinutes;
}
