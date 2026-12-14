import { formatTimestampInTimezone } from "./config";

export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (secs > 0 || parts.length === 0) parts.push(`${secs}s`);
  return parts.join(" ");
}

export interface TrackedUser {
  userId: string;
  displayName: string;
  username?: string;
}

export function formatUserLabelHtml(user: TrackedUser): string {
  const safeName = escapeHtml(user.displayName || user.userId);
  if (user.username) {
    const cleanUsername = escapeHtml(user.username.replace(/^@/, ""));
    return `<b>${safeName}</b> (@${cleanUsername})`;
  }
  return `<b>${safeName}</b> (<code>${escapeHtml(user.userId)}</code>)`;
}

interface UserState {
  isOnline: boolean | null;
  onlineSince: Date | null;
  lastOnlineNotifiedAt: Date | null;
}

export interface StatusTrackerOptions {
  cooldownSeconds?: number;
  notifyOffline?: boolean;
  timezone?: string;
}

export class StatusTracker {
  private readonly cooldownSeconds: number;
  private readonly notifyOffline: boolean;
  private readonly timezone: string;
  private readonly users = new Map<string, TrackedUser>();
  private readonly states = new Map<string, UserState>();

  constructor(options: StatusTrackerOptions = {}) {
    this.cooldownSeconds = options.cooldownSeconds ?? 60;
    this.notifyOffline = options.notifyOffline ?? false;
    this.timezone = options.timezone ?? "UTC";
  }

  registerUser(
    user: TrackedUser,
    initialOnline: boolean | null = null,
    now: Date = new Date()
  ): void {
    this.users.set(user.userId, user);
    this.states.set(user.userId, {
      isOnline: initialOnline,
      onlineSince: initialOnline === true ? now : null,
      lastOnlineNotifiedAt: null,
    });
  }

  hasUser(userId: string): boolean {
    return this.users.has(userId);
  }

  getUser(userId: string): TrackedUser | undefined {
    return this.users.get(userId);
  }

  get trackedCount(): number {
    return this.users.size;
  }

  get onlineCount(): number {
    let count = 0;
    for (const state of this.states.values()) {
      if (state.isOnline === true) count += 1;
    }
    return count;
  }

  handleStatusChange(
    userId: string,
    isOnline: boolean | null,
    now: Date = new Date()
  ): string | null {
    const user = this.users.get(userId);
    const state = this.states.get(userId);
    if (!user || !state || isOnline === null) {
      return null;
    }

    if (isOnline) {
      if (state.isOnline === true) {
        // Ignore repeated UserStatusOnline refreshes while already online.
        return null;
      }

      state.isOnline = true;
      state.onlineSince = now;

      if (state.lastOnlineNotifiedAt !== null) {
        const elapsedSeconds = (now.getTime() - state.lastOnlineNotifiedAt.getTime()) / 1000;
        if (elapsedSeconds < this.cooldownSeconds) {
          return null;
        }
      }

      state.lastOnlineNotifiedAt = now;
      const formattedTime = formatTimestampInTimezone(now, this.timezone);
      return (
        `🟢 ${formatUserLabelHtml(user)} is now <b>online</b>\n` +
        `🕒 ${escapeHtml(formattedTime)}`
      );
    }

    const wasOnline = state.isOnline === true;
    const onlineSince = state.onlineSince;
    state.isOnline = false;
    state.onlineSince = null;

    if (!wasOnline || !this.notifyOffline) {
      return null;
    }

    const formattedTime = formatTimestampInTimezone(now, this.timezone);
    const durationLine =
      onlineSince !== null
        ? `\n⏱ Online for: <code>${escapeHtml(
            formatDuration((now.getTime() - onlineSince.getTime()) / 1000)
          )}</code>`
        : "";

    return (
      `⚪ ${formatUserLabelHtml(user)} went <b>offline</b>\n` +
      `🕒 ${escapeHtml(formattedTime)}` +
      durationLine
    );
  }
}
