import { formatTimestampInTimezone } from "./config";
import { getMessages, Locale } from "./i18n";
import { getLocalTimeParts } from "./quietHours";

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
  sourceIdentifier?: string;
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
  lastNotifiedDateKey: string | null;
}

export interface StatusTrackerOptions {
  cooldownSeconds?: number;
  notifyOffline?: boolean;
  notifyOncePerDay?: boolean;
  mutualOnlineAlert?: boolean;
  timezone?: string;
  locale?: Locale;
}

export interface StatusTransition {
  user: TrackedUser;
  isOnline: boolean;
  message: string;
  shouldNotify: boolean;
  mutualOnlineMessage?: string;
  durationSeconds?: number;
  timestamp: Date;
}

export class StatusTracker {
  private readonly cooldownSeconds: number;
  private readonly notifyOffline: boolean;
  private readonly notifyOncePerDay: boolean;
  private readonly mutualOnlineAlert: boolean;
  private readonly timezone: string;
  private readonly locale: Locale;
  private readonly users = new Map<string, TrackedUser>();
  private readonly states = new Map<string, UserState>();
  private mutualActive = false;

  constructor(options: StatusTrackerOptions = {}) {
    this.cooldownSeconds = options.cooldownSeconds ?? 60;
    this.notifyOffline = options.notifyOffline ?? false;
    this.notifyOncePerDay = options.notifyOncePerDay ?? false;
    this.mutualOnlineAlert = options.mutualOnlineAlert ?? false;
    this.timezone = options.timezone ?? "UTC";
    this.locale = options.locale ?? "en";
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
      lastNotifiedDateKey: null,
    });
    this.mutualActive = this.onlineCount >= 2;
  }

  unregisterUser(identifier: string): TrackedUser | null {
    const normalized = identifier.trim().replace(/^@/, "").toLowerCase();
    for (const [id, user] of this.users.entries()) {
      const uname = (user.username ?? "").replace(/^@/, "").toLowerCase();
      const source = (user.sourceIdentifier ?? "").replace(/^@/, "").toLowerCase();
      if (id === identifier.trim() || (uname && uname === normalized) || (source && source === normalized)) {
        this.users.delete(id);
        this.states.delete(id);
        this.mutualActive = this.onlineCount >= 2;
        return user;
      }
    }
    return null;
  }

  hasUser(userId: string): boolean {
    return this.users.has(userId);
  }

  getUser(userId: string): TrackedUser | undefined {
    return this.users.get(userId);
  }

  listUsers(): Array<{ user: TrackedUser; isOnline: boolean | null }> {
    const result: Array<{ user: TrackedUser; isOnline: boolean | null }> = [];
    for (const [id, user] of this.users.entries()) {
      result.push({ user, isOnline: this.states.get(id)?.isOnline ?? null });
    }
    return result;
  }

  getOnlineUsers(): TrackedUser[] {
    const online: TrackedUser[] = [];
    for (const [id, user] of this.users.entries()) {
      if (this.states.get(id)?.isOnline === true) {
        online.push(user);
      }
    }
    return online;
  }

  getSourceIdentifiers(): string[] {
    return Array.from(this.users.values()).map(
      (u) => u.sourceIdentifier ?? (u.username ? `@${u.username}` : u.userId)
    );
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

  /**
   * Processes a presence update and returns transition details (or null if unchanged).
   */
  handleStatusEvent(
    userId: string,
    isOnline: boolean | null,
    now: Date = new Date()
  ): StatusTransition | null {
    const user = this.users.get(userId);
    const state = this.states.get(userId);
    if (!user || !state || isOnline === null) {
      return null;
    }

    const msgs = getMessages(this.locale);

    if (isOnline) {
      if (state.isOnline === true) {
        return null;
      }

      state.isOnline = true;
      state.onlineSince = now;

      const { dateKey } = getLocalTimeParts(now, this.timezone);
      let shouldNotify = true;

      if (this.notifyOncePerDay && state.lastNotifiedDateKey === dateKey) {
        shouldNotify = false;
      } else if (state.lastOnlineNotifiedAt !== null) {
        const elapsedSeconds = (now.getTime() - state.lastOnlineNotifiedAt.getTime()) / 1000;
        if (elapsedSeconds < this.cooldownSeconds) {
          shouldNotify = false;
        }
      }

      if (shouldNotify) {
        state.lastOnlineNotifiedAt = now;
        state.lastNotifiedDateKey = dateKey;
      }

      const formattedTime = formatTimestampInTimezone(now, this.timezone);
      const message = msgs.onlineAlert(formatUserLabelHtml(user), escapeHtml(formattedTime));

      let mutualOnlineMessage: string | undefined;
      if (this.mutualOnlineAlert) {
        const onlineUsers = this.getOnlineUsers();
        if (onlineUsers.length >= 2 && !this.mutualActive) {
          this.mutualActive = true;
          const usersHtml = onlineUsers.map((u) => formatUserLabelHtml(u)).join(" + ");
          mutualOnlineMessage = msgs.mutualOnlineAlert(usersHtml, escapeHtml(formattedTime));
        }
      }

      return {
        user,
        isOnline: true,
        message,
        shouldNotify,
        mutualOnlineMessage,
        timestamp: now,
      };
    }

    const wasOnline = state.isOnline === true;
    const onlineSince = state.onlineSince;
    state.isOnline = false;
    state.onlineSince = null;

    if (this.onlineCount < 2) {
      this.mutualActive = false;
    }

    if (!wasOnline) {
      return null;
    }

    const durationSeconds =
      onlineSince !== null ? Math.max(0, Math.round((now.getTime() - onlineSince.getTime()) / 1000)) : undefined;
    const formattedTime = formatTimestampInTimezone(now, this.timezone);
    const durationHtml = durationSeconds !== undefined ? escapeHtml(formatDuration(durationSeconds)) : undefined;
    const message = msgs.offlineAlert(formatUserLabelHtml(user), escapeHtml(formattedTime), durationHtml);

    return {
      user,
      isOnline: false,
      message,
      shouldNotify: this.notifyOffline,
      durationSeconds,
      timestamp: now,
    };
  }

  handleStatusChange(
    userId: string,
    isOnline: boolean | null,
    now: Date = new Date()
  ): string | null {
    const transition = this.handleStatusEvent(userId, isOnline, now);
    if (!transition || !transition.shouldNotify) {
      return null;
    }
    return transition.message;
  }
}
