import { Api } from "teleproto";

/**
 * Converts numeric Telegram user IDs into safe JS numbers when possible
 * while preserving @usernames and +phone strings.
 */
export function resolveEntityIdentifier(raw: string): string | number {
  if (/^\d+$/.test(raw)) {
    const num = Number(raw);
    if (Number.isSafeInteger(num)) {
      return num;
    }
  }
  return raw;
}

/**
 * Formats a Telegram user's display name with fallbacks to @username or ID.
 */
export function buildUserDisplayName(user: Api.User): string {
  const parts = [user.firstName, user.lastName].filter((p): p is string => Boolean(p));
  if (parts.length > 0) {
    return parts.join(" ");
  }
  if (user.username) {
    return `@${user.username}`;
  }
  return user.id.toString();
}

/**
 * Extracts initial online state and a human-readable status label from an Api.User.
 */
export function extractUserStatus(user: Api.User): {
  initialOnline: boolean | null;
  statusLabel: string;
} {
  const status = user.status;
  if (status instanceof Api.UserStatusOnline) {
    return { initialOnline: true, statusLabel: "online" };
  }
  if (status instanceof Api.UserStatusOffline) {
    return { initialOnline: false, statusLabel: "offline" };
  }
  const name = status ? status.className : "Hidden";
  return { initialOnline: null, statusLabel: `hidden (${name})` };
}
