import fs from "node:fs";
import path from "node:path";
import { formatTimestampInTimezone } from "./config";
import { getLocalTimeParts } from "./quietHours";
import { escapeHtml, formatDuration, formatUserLabelHtml, TrackedUser } from "./tracker";

export interface DailyUserStats {
  userId: string;
  displayName: string;
  username?: string;
  sessionsCount: number;
  totalOnlineSeconds: number;
  activeSessionStartedAt?: string;
  firstSeenAt?: string;
  lastSeenAt?: string;
}

interface PersistedHistoryData {
  days: Record<string, Record<string, DailyUserStats>>;
}

/**
 * Lightweight JSON-backed daily presence statistics store.
 */
export class PresenceHistoryStore {
  private data: PersistedHistoryData = { days: {} };

  constructor(
    private readonly filePath: string | null,
    private readonly timezone: string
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
        this.data = parsed;
      }
    } catch {
      // Start fresh if the history file is unreadable or corrupt.
      this.data = { days: {} };
    }
  }

  private save(): void {
    if (!this.filePath) {
      return;
    }
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    // Keep at most the latest 30 days to avoid unbounded file growth.
    const keys = Object.keys(this.data.days).sort();
    while (keys.length > 30) {
      const oldest = keys.shift();
      if (oldest) delete this.data.days[oldest];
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
      };
      this.data.days[dateKey][user.userId] = entry;
    } else {
      entry.displayName = user.displayName;
      entry.username = user.username;
    }
    return entry;
  }

  recordOnline(user: TrackedUser, now: Date = new Date()): void {
    const { dateKey } = getLocalTimeParts(now, this.timezone);
    const entry = this.getOrCreateEntry(dateKey, user);
    const iso = now.toISOString();

    entry.sessionsCount += 1;
    entry.activeSessionStartedAt = iso;
    if (!entry.firstSeenAt) {
      entry.firstSeenAt = iso;
    }
    entry.lastSeenAt = iso;
    this.save();
  }

  recordOffline(user: TrackedUser, now: Date = new Date()): void {
    const { dateKey } = getLocalTimeParts(now, this.timezone);
    const entry = this.getOrCreateEntry(dateKey, user);
    const iso = now.toISOString();

    if (entry.activeSessionStartedAt) {
      const elapsed = Math.max(
        0,
        (now.getTime() - new Date(entry.activeSessionStartedAt).getTime()) / 1000
      );
      entry.totalOnlineSeconds += Math.round(elapsed);
      entry.activeSessionStartedAt = undefined;
    } else {
      // Check if an active session started the previous day
      const dayKeys = Object.keys(this.data.days).sort();
      const prevKey = dayKeys.filter((k) => k < dateKey).pop();
      const prevEntry = prevKey ? this.data.days[prevKey]?.[user.userId] : undefined;
      if (prevEntry?.activeSessionStartedAt) {
        const elapsed = Math.max(
          0,
          (now.getTime() - new Date(prevEntry.activeSessionStartedAt).getTime()) / 1000
        );
        entry.totalOnlineSeconds += Math.round(elapsed);
        prevEntry.activeSessionStartedAt = undefined;
      }
    }

    entry.lastSeenAt = iso;
    this.save();
  }

  getDayStats(dateKey: string): DailyUserStats[] {
    const day = this.data.days[dateKey];
    if (!day) {
      return [];
    }
    return Object.values(day);
  }

  getTodayStatsMap(now: Date = new Date()): Map<string, { sessionsCount: number; totalOnlineSeconds: number; lastSeenAt?: string }> {
    const { dateKey } = getLocalTimeParts(now, this.timezone);
    const map = new Map<string, { sessionsCount: number; totalOnlineSeconds: number; lastSeenAt?: string }>();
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
      });
    }
    return map;
  }

  exportCsv(now: Date = new Date()): string {
    const csvCell = (val: string | number | undefined): string => {
      const str = String(val ?? "");
      // Prevent spreadsheet formula injection on untrusted Telegram display names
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
    const { dateKey } = getLocalTimeParts(now, this.timezone);
    const entries = this.getDayStats(dateKey);

    if (entries.length === 0) {
      return (
        `📊 <b>Daily Presence Summary (${escapeHtml(dateKey)})</b>\n` +
        "No online activity recorded today."
      );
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

      return (
        `• ${label}\n` +
        `  Sessions: <code>${entry.sessionsCount}</code> | Total: <code>${escapeHtml(
          formatDuration(totalSecs)
        )}</code>\n` +
        `  Last activity: <code>${escapeHtml(lastSeenText)}</code>`
      );
    });

    return `📊 <b>Daily Presence Summary (${escapeHtml(dateKey)})</b>\n\n${lines.join("\n\n")}`;
  }
}
