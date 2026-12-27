import fs from "node:fs";
import path from "node:path";
import { formatTimestampInTimezone } from "./config";
import { getMessages, Locale } from "./i18n";
import { getLocalTimeParts } from "./quietHours";
import { escapeHtml, formatDuration, formatUserLabelHtml, TrackedUser } from "./tracker";

export interface ActivityInterval {
  start: string;
  end?: string;
}

export interface TimelineSegment {
  startPct: number;
  widthPct: number;
  label: string;
}

export interface RecentActivityEvent {
  timestamp: string;
  formattedTime: string;
  userId: string;
  displayName: string;
  username?: string;
  eventType: "online" | "offline";
  durationFormatted?: string;
}

export interface DailyUserStats {
  userId: string;
  displayName: string;
  username?: string;
  sessionsCount: number;
  totalOnlineSeconds: number;
  activeSessionStartedAt?: string;
  firstSeenAt?: string;
  lastSeenAt?: string;
  intervals?: ActivityInterval[];
}

interface PersistedHistoryData {
  days: Record<string, Record<string, DailyUserStats>>;
  recentEvents?: RecentActivityEvent[];
}

/**
 * Lightweight JSON-backed daily presence statistics, 24h intervals, and recent events store.
 */
export class PresenceHistoryStore {
  private data: PersistedHistoryData = { days: {}, recentEvents: [] };

  constructor(
    private readonly filePath: string | null,
    private readonly timezone: string,
    private readonly locale: Locale = "en"
  ) {
    if (this.filePath) {
      this.load();
    }
  }

  private load(): void {
    if (!this.filePath || !fs.existsSync(this.filePath)) {
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8")) as PersistedHistoryData;
      if (parsed && typeof parsed.days === "object" && parsed.days !== null) {
        this.data = {
          days: parsed.days,
          recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents : [],
        };
      }
    } catch {
      this.data = { days: {}, recentEvents: [] };
    }
  }

  private save(): void {
    if (!this.filePath) {
      return;
    }
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const keys = Object.keys(this.data.days).sort();
    while (keys.length > 30) {
      const oldest = keys.shift();
      if (oldest) delete this.data.days[oldest];
    }
    if (this.data.recentEvents && this.data.recentEvents.length > 50) {
      this.data.recentEvents = this.data.recentEvents.slice(0, 50);
    }
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), "utf8");
  }

  private getOrCreateEntry(dateKey: string, user: TrackedUser): DailyUserStats {
    if (!this.data.days[dateKey]) {
      this.data.days[dateKey] = {};
    }
    let entry = this.data.days[dateKey][user.userId];
    if (!entry) {
      entry = {
        userId: user.userId,
        displayName: user.displayName,
        username: user.username,
        sessionsCount: 0,
        totalOnlineSeconds: 0,
        intervals: [],
      };
      this.data.days[dateKey][user.userId] = entry;
    } else {
      entry.displayName = user.displayName;
      entry.username = user.username;
      if (!entry.intervals) {
        entry.intervals = [];
      }
    }
    return entry;
  }

  private pushRecentEvent(event: RecentActivityEvent): void {
    if (!this.data.recentEvents) {
      this.data.recentEvents = [];
    }
    this.data.recentEvents.unshift(event);
    if (this.data.recentEvents.length > 50) {
      this.data.recentEvents.length = 50;
    }
  }

  recordOnline(user: TrackedUser, now: Date = new Date()): void {
    const { dateKey } = getLocalTimeParts(now, this.timezone);
    const entry = this.getOrCreateEntry(dateKey, user);
    const iso = now.toISOString();

    entry.sessionsCount += 1;
    entry.activeSessionStartedAt = iso;
    entry.intervals?.push({ start: iso });
    if (entry.intervals && entry.intervals.length > 200) {
      entry.intervals = entry.intervals.slice(-200);
    }
    if (!entry.firstSeenAt) {
      entry.firstSeenAt = iso;
    }
    entry.lastSeenAt = iso;

    this.pushRecentEvent({
      timestamp: iso,
      formattedTime: formatTimestampInTimezone(now, this.timezone),
      userId: user.userId,
      displayName: user.displayName,
      username: user.username,
      eventType: "online",
    });
    this.save();
  }

  private closeLatestOpenInterval(intervals: ActivityInterval[] | undefined, endIso: string): void {
    if (!intervals) return;
    for (let i = intervals.length - 1; i >= 0; i -= 1) {
      if (!intervals[i].end) {
        intervals[i].end = endIso;
        return;
      }
    }
  }

  recordOffline(user: TrackedUser, now: Date = new Date()): void {
    const { dateKey } = getLocalTimeParts(now, this.timezone);
    const entry = this.getOrCreateEntry(dateKey, user);
    const iso = now.toISOString();
    let sessionSeconds: number | undefined;

    if (entry.activeSessionStartedAt) {
      const elapsed = Math.max(
        0,
        (now.getTime() - new Date(entry.activeSessionStartedAt).getTime()) / 1000
      );
      sessionSeconds = Math.round(elapsed);
      entry.totalOnlineSeconds += sessionSeconds;
      entry.activeSessionStartedAt = undefined;
      this.closeLatestOpenInterval(entry.intervals, iso);
    } else {
      const dayKeys = Object.keys(this.data.days).sort();
      const prevKey = dayKeys.filter((k) => k < dateKey).pop();
      const prevEntry = prevKey ? this.data.days[prevKey]?.[user.userId] : undefined;
      if (prevEntry?.activeSessionStartedAt) {
        const elapsed = Math.max(
          0,
          (now.getTime() - new Date(prevEntry.activeSessionStartedAt).getTime()) / 1000
        );
        sessionSeconds = Math.round(elapsed);
        entry.totalOnlineSeconds += sessionSeconds;
        prevEntry.activeSessionStartedAt = undefined;
        this.closeLatestOpenInterval(prevEntry.intervals, iso);
      }
    }

    entry.lastSeenAt = iso;
    this.pushRecentEvent({
      timestamp: iso,
      formattedTime: formatTimestampInTimezone(now, this.timezone),
      userId: user.userId,
      displayName: user.displayName,
      username: user.username,
      eventType: "offline",
      durationFormatted: sessionSeconds !== undefined ? formatDuration(sessionSeconds) : undefined,
    });
    this.save();
  }

  getDayStats(dateKey: string): DailyUserStats[] {
    const day = this.data.days[dateKey];
    if (!day) {
      return [];
    }
    return Object.values(day);
  }

  getRecentEvents(limit = 20): RecentActivityEvent[] {
    return (this.data.recentEvents ?? []).slice(0, limit);
  }

  getTodayTimelineSegments(userId: string, now: Date = new Date()): TimelineSegment[] {
    const { dateKey } = getLocalTimeParts(now, this.timezone);
    const entry = this.data.days[dateKey]?.[userId];
    if (!entry?.intervals?.length) {
      return [];
    }

    const segments: TimelineSegment[] = [];
    for (const iv of entry.intervals) {
      const startDate = new Date(iv.start);
      const endDate = iv.end ? new Date(iv.end) : now;
      const startParts = getLocalTimeParts(startDate, this.timezone);
      const endParts = getLocalTimeParts(endDate, this.timezone);

      const startMin = startParts.dateKey < dateKey ? 0 : startParts.minutesOfDay;
      const endMin = endParts.dateKey > dateKey ? 1440 : Math.max(startMin, endParts.minutesOfDay);

      const startPct = Number(((startMin / 1440) * 100).toFixed(2));
      const rawWidth = ((endMin - startMin) / 1440) * 100;
      const widthPct = Number(Math.max(0.8, rawWidth).toFixed(2));

      const fmt = (m: number) =>
        `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      segments.push({
        startPct,
        widthPct: Math.min(widthPct, Number((100 - startPct).toFixed(2))),
        label: `${fmt(startMin)}–${iv.end ? fmt(endMin) : "now"}`,
      });
    }
    return segments;
  }

  getTodayStatsMap(
    now: Date = new Date()
  ): Map<
    string,
    {
      sessionsCount: number;
      totalOnlineSeconds: number;
      lastSeenAt?: string;
      timelineSegments: TimelineSegment[];
    }
  > {
    const { dateKey } = getLocalTimeParts(now, this.timezone);
    const map = new Map<
      string,
      {
        sessionsCount: number;
        totalOnlineSeconds: number;
        lastSeenAt?: string;
        timelineSegments: TimelineSegment[];
      }
    >();
    for (const entry of this.getDayStats(dateKey)) {
      let totalSecs = entry.totalOnlineSeconds;
      if (entry.activeSessionStartedAt) {
        totalSecs += Math.max(
          0,
          Math.round((now.getTime() - new Date(entry.activeSessionStartedAt).getTime()) / 1000)
        );
      }
      map.set(entry.userId, {
        sessionsCount: entry.sessionsCount,
        totalOnlineSeconds: totalSecs,
        lastSeenAt: entry.lastSeenAt,
        timelineSegments: this.getTodayTimelineSegments(entry.userId, now),
      });
    }
    return map;
  }

  exportCsv(now: Date = new Date()): string {
    const csvCell = (val: string | number | undefined): string => {
      const str = String(val ?? "");
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replaceAll('"', '""')}"`;
    };

    const header = [
      "date",
      "user_id",
      "display_name",
      "username",
      "sessions_count",
      "total_online_seconds",
      "total_online_formatted",
      "first_seen_at",
      "last_seen_at",
    ].join(",");

    const rows: string[] = [header];
    const dayKeys = Object.keys(this.data.days).sort();
    for (const dateKey of dayKeys) {
      const entries = Object.values(this.data.days[dateKey] ?? {});
      for (const entry of entries) {
        let totalSecs = entry.totalOnlineSeconds;
        if (entry.activeSessionStartedAt) {
          totalSecs += Math.max(
            0,
            Math.round((now.getTime() - new Date(entry.activeSessionStartedAt).getTime()) / 1000)
          );
        }
        rows.push(
          [
            csvCell(dateKey),
            csvCell(entry.userId),
            csvCell(entry.displayName),
            csvCell(entry.username ? entry.username.replace(/^@/, "") : ""),
            csvCell(entry.sessionsCount),
            csvCell(totalSecs),
            csvCell(formatDuration(totalSecs)),
            csvCell(entry.firstSeenAt ?? ""),
            csvCell(entry.lastSeenAt ?? ""),
          ].join(",")
        );
      }
    }

    return rows.join("\n") + "\n";
  }

  formatDailySummaryHtml(now: Date = new Date()): string {
    const msgs = getMessages(this.locale);
    const { dateKey } = getLocalTimeParts(now, this.timezone);
    const entries = this.getDayStats(dateKey);

    if (entries.length === 0) {
      return `${msgs.dailySummaryHeader(escapeHtml(dateKey))}\n${msgs.dailySummaryEmpty}`;
    }

    const lines = entries.map((entry) => {
      let totalSecs = entry.totalOnlineSeconds;
      if (entry.activeSessionStartedAt) {
        totalSecs += Math.max(
          0,
          Math.round((now.getTime() - new Date(entry.activeSessionStartedAt).getTime()) / 1000)
        );
      }
      const label = formatUserLabelHtml({
        userId: entry.userId,
        displayName: entry.displayName,
        username: entry.username,
      });
      const lastSeenText = entry.lastSeenAt
        ? formatTimestampInTimezone(new Date(entry.lastSeenAt), this.timezone)
        : "—";

      return msgs.dailySummaryLine(
        label,
        entry.sessionsCount,
        escapeHtml(formatDuration(totalSecs)),
        escapeHtml(lastSeenText)
      );
    });

    return `${msgs.dailySummaryHeader(escapeHtml(dateKey))}\n\n${lines.join("\n\n")}`;
  }
}
