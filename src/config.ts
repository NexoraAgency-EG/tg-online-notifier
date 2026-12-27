import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { Locale, parseLocale } from "./i18n";
import { LogLevel, normalizeLogLevel } from "./logger";
import {
  parseDailyTime,
  parseQuietHours,
  parseQuietHoursMode,
  QuietHoursMode,
  QuietHoursWindow,
} from "./quietHours";

export interface AppConfig {
  apiId: number;
  apiHash: string;
  sessionString: string;
  targetUsers: string[];
  botToken?: string;
  notifyChatId?: string;
  webhookUrl?: string;
  notifyOffline: boolean;
  notifyOnStartup: boolean;
  notifyOncePerDay: boolean;
  mutualOnlineAlert: boolean;
  cooldownSeconds: number;
  timezone: string;
  locale: Locale;
  quietHours: QuietHoursWindow | null;
  quietHoursMode: QuietHoursMode;
  enableDailySummary: boolean;
  dailySummaryMinutes: number;
  historyFile: string;
  enableBotCommands: boolean;
  logLevel: LogLevel;
  enableHealthServer: boolean;
  enableDashboard: boolean;
  dashboardToken?: string;
  port: number;
  host: string;
  envFilePath?: string;
}

export function parseBool(raw: string | undefined, defaultValue: boolean): boolean {
  if (raw === undefined || raw.trim() === "") {
    return defaultValue;
  }
  const normalized = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on", "y"].includes(normalized)) {
    return true;
  }
  if (["0", "false", "no", "off", "n"].includes(normalized)) {
    return false;
  }
  throw new Error(`Invalid boolean value: ${JSON.stringify(raw)}`);
}

export function parseTargetUsers(raw: string | undefined): string[] {
  if (!raw || raw.trim() === "") {
    return [];
  }
  const result: string[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const item = part.trim();
    if (!item || seen.has(item)) {
      continue;
    }
    seen.add(item);
    result.push(item);
  }
  return result;
}

const OFFSET_REGEX = /^(?:UTC)?([+-])(\d{1,2})(?::?(\d{2}))?$/i;

export function validateTimezone(raw: string | undefined): string {
  const value = (raw ?? "UTC").trim() || "UTC";
  if (value.toUpperCase() === "UTC") {
    return "UTC";
  }

  const offsetMatch = OFFSET_REGEX.exec(value);
  if (offsetMatch) {
    const hours = Number(offsetMatch[2]);
    const minutes = Number(offsetMatch[3] ?? "0");
    if (hours > 23 || minutes > 59) {
      throw new Error(`Invalid UTC offset timezone: ${JSON.stringify(value)}`);
    }
    return value;
  }

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return value;
  } catch {
    throw new Error(
      `Invalid TIMEZONE ${JSON.stringify(value)}. Use an IANA timezone like "Africa/Cairo" or an offset like "UTC+2".`
    );
  }
}

export function formatTimestampInTimezone(date: Date, tz: string): string {
  if (tz.toUpperCase() === "UTC") {
    return date.toISOString().replace("T", " ").slice(0, 19) + " UTC";
  }

  const offsetMatch = OFFSET_REGEX.exec(tz);
  if (offsetMatch) {
    const sign = offsetMatch[1] === "+" ? 1 : -1;
    const hours = Number(offsetMatch[2]);
    const minutes = Number(offsetMatch[3] ?? "0");
    const shifted = new Date(date.getTime() + sign * (hours * 60 + minutes) * 60_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    const offsetStr = `${offsetMatch[1]}${pad(hours)}:${pad(minutes)}`;
    return (
      `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())} ` +
      `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())} UTC${offsetStr}`
    );
  }

  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZoneName: "short",
  });
  return formatter.format(date);
}

export interface LoadConfigOptions {
  envPath?: string;
  requireTargets?: boolean;
  requireSession?: boolean;
}

export function loadConfig(options: LoadConfigOptions = {}): AppConfig {
  const { envPath, requireTargets = true, requireSession = true } = options;

  let resolvedEnvFile: string | undefined;
  if (envPath) {
    resolvedEnvFile = path.resolve(envPath);
    dotenv.config({ path: resolvedEnvFile, quiet: true });
  } else {
    const defaultEnv = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(defaultEnv)) {
      resolvedEnvFile = defaultEnv;
      dotenv.config({ path: defaultEnv, quiet: true });
    }
  }

  const rawApiId = (process.env.TG_API_ID ?? "").trim();
  const apiId = Number(rawApiId);
  if (!rawApiId || !Number.isInteger(apiId) || apiId <= 0) {
    throw new Error("TG_API_ID must be a positive integer from https://my.telegram.org");
  }

  const apiHash = (process.env.TG_API_HASH ?? "").trim();
  if (!apiHash) {
    throw new Error("TG_API_HASH is required (obtain it from https://my.telegram.org)");
  }

  const sessionString = (process.env.TG_SESSION_STRING ?? "").trim();
  if (requireSession && !sessionString) {
    throw new Error(
      "TG_SESSION_STRING is required. Generate one locally with: npx tg-online-notifier session"
    );
  }

  const targetUsers = parseTargetUsers(process.env.TARGET_USERS);
  if (requireTargets && targetUsers.length === 0) {
    throw new Error("TARGET_USERS must include at least one @username, phone number, or user ID");
  }

  const botToken = (process.env.BOT_TOKEN ?? "").trim() || undefined;
  const notifyChatId = (process.env.NOTIFY_CHAT_ID ?? "").trim() || undefined;
  if (Boolean(botToken) !== Boolean(notifyChatId)) {
    throw new Error(
      "BOT_TOKEN and NOTIFY_CHAT_ID must both be set together, or both left empty to use Saved Messages"
    );
  }

  const webhookUrl = (process.env.WEBHOOK_URL ?? "").trim() || undefined;
  if (webhookUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(webhookUrl);
    } catch {
      throw new Error(`Invalid WEBHOOK_URL: ${JSON.stringify(webhookUrl)}`);
    }
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      throw new Error("WEBHOOK_URL must use http:// or https://");
    }
  }

  const notifyOffline = parseBool(process.env.NOTIFY_OFFLINE, false);
  const notifyOnStartup = parseBool(process.env.NOTIFY_ON_STARTUP, true);
  const notifyOncePerDay = parseBool(process.env.NOTIFY_ONCE_PER_DAY, false);
  const mutualOnlineAlert = parseBool(process.env.MUTUAL_ONLINE_ALERT, false);

  const rawCooldown = (process.env.COOLDOWN_SECONDS ?? "60").trim();
  const cooldownSeconds = Number(rawCooldown);
  if (!Number.isFinite(cooldownSeconds) || cooldownSeconds < 0) {
    throw new Error(`COOLDOWN_SECONDS must be a non-negative number, got ${JSON.stringify(rawCooldown)}`);
  }

  const timezone = validateTimezone(process.env.TIMEZONE);
  const locale = parseLocale(process.env.LOCALE);
  const quietHours = parseQuietHours(process.env.QUIET_HOURS);
  const quietHoursMode = parseQuietHoursMode(process.env.QUIET_HOURS_MODE);
  const enableDailySummary = parseBool(process.env.ENABLE_DAILY_SUMMARY, false);
  const dailySummaryMinutes = parseDailyTime(process.env.DAILY_SUMMARY_TIME, "23:55");
  const historyFile = (process.env.HISTORY_FILE ?? "data/history.json").trim() || "data/history.json";
  const enableBotCommands = parseBool(process.env.ENABLE_BOT_COMMANDS, true);
  const logLevel = normalizeLogLevel(process.env.LOG_LEVEL);

  const port = Number((process.env.PORT ?? "3000").trim());
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`PORT must be an integer between 1 and 65535, got ${process.env.PORT}`);
  }

  const hasEnvPort = Boolean((process.env.PORT ?? "").trim());
  const enableHealthServer = parseBool(process.env.ENABLE_HEALTH_SERVER, hasEnvPort);
  const enableDashboard = parseBool(process.env.ENABLE_DASHBOARD, true);
  const dashboardToken = (process.env.DASHBOARD_TOKEN ?? "").trim() || undefined;
  const host = (process.env.HOST ?? "0.0.0.0").trim() || "0.0.0.0";

  return {
    apiId,
    apiHash,
    sessionString,
    targetUsers,
    botToken,
    notifyChatId,
    webhookUrl,
    notifyOffline,
    notifyOnStartup,
    notifyOncePerDay,
    mutualOnlineAlert,
    cooldownSeconds,
    timezone,
    locale,
    quietHours,
    quietHoursMode,
    enableDailySummary,
    dailySummaryMinutes,
    historyFile,
    enableBotCommands,
    logLevel,
    enableHealthServer,
    enableDashboard,
    dashboardToken,
    port,
    host,
    envFilePath: resolvedEnvFile,
  };
}

/**
 * Updates TARGET_USERS inside an existing .env file when modified dynamically via bot commands.
 */
export function updateEnvTargetUsers(envFilePath: string | undefined, targets: string[]): boolean {
  if (!envFilePath || !fs.existsSync(envFilePath)) {
    return false;
  }
  const content = fs.readFileSync(envFilePath, "utf8");
  const nextLine = `TARGET_USERS=${targets.join(",")}`;
  const lines = content.split(/\r?\n/);
  let replaced = false;
  const updated = lines.map((line) => {
    if (/^\s*TARGET_USERS\s*=/.test(line)) {
      replaced = true;
      return nextLine;
    }
    return line;
  });
  if (!replaced) {
    updated.push(nextLine);
  }
  fs.writeFileSync(envFilePath, updated.join("\n"), "utf8");
  return true;
}
