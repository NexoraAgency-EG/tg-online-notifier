import http from "node:http";
import { Api, TelegramClient } from "teleproto";
import { UserUpdate, UserUpdateEvent } from "teleproto/events/UserUpdate";
import { LogLevel as TeleprotoLogLevel } from "teleproto/extensions/Logger";
import { StringSession } from "teleproto/sessions";
import { AppConfig } from "./config";
import { startHealthServer } from "./healthServer";
import { Logger } from "./logger";
import { BotApiNotifier, Notifier, SavedMessagesNotifier } from "./notifier";
import { escapeHtml, StatusTracker, TrackedUser } from "./tracker";

function buildDisplayName(user: Api.User): string {
  const parts = [user.firstName, user.lastName].filter((p): p is string => Boolean(p));
  if (parts.length > 0) {
    return parts.join(" ");
  }
  if (user.username) {
    return `@${user.username}`;
  }
  return user.id.toString();
}

function extractInitialStatus(user: Api.User): {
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

function mapTeleprotoLogLevel(level: AppConfig["logLevel"]): TeleprotoLogLevel {
  if (level === "DEBUG") return TeleprotoLogLevel.DEBUG;
  if (level === "WARN") return TeleprotoLogLevel.WARN;
  if (level === "ERROR") return TeleprotoLogLevel.ERROR;
  return TeleprotoLogLevel.INFO;
}

function resolveEntityIdentifier(raw: string): string | number {
  if (/^\d+$/.test(raw)) {
    const num = Number(raw);
    if (Number.isSafeInteger(num)) {
      return num;
    }
  }
  return raw;
}

export async function runMonitor(config: AppConfig): Promise<void> {
  const logger = new Logger(config.logLevel, "monitor");

  const client = new TelegramClient(
    new StringSession(config.sessionString),
    config.apiId,
    config.apiHash,
    {
      connectionRetries: 10,
      retryDelay: 5000,
      autoReconnect: true,
    }
  );
  client.setLogLevel(mapTeleprotoLogLevel(config.logLevel));

  let isConnected = false;
  let healthServer: http.Server | undefined;

  const tracker = new StatusTracker({
    cooldownSeconds: config.cooldownSeconds,
    notifyOffline: config.notifyOffline,
    timezone: config.timezone,
  });

  if (config.enableHealthServer) {
    healthServer = startHealthServer(
      config.host,
      config.port,
      () => ({
        connected: isConnected,
        trackedTargets: tracker.trackedCount,
        onlineTargets: tracker.onlineCount,
      }),
      logger
    );
  }

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    isConnected = false;
    try {
      await client.disconnect();
    } catch {
      // Ignore disconnect errors during shutdown
    }
    if (healthServer) {
      await new Promise<void>((resolve) => healthServer?.close(() => resolve()));
    }
    process.exit(0);
  };

  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));

  await client.connect();
  if (!(await client.isUserAuthorized())) {
    throw new Error(
      "TG_SESSION_STRING is invalid or expired. Generate a new one with: npx tg-online-notifier session"
    );
  }
  isConnected = true;

  const me = await client.getMe();
  logger.info(`Connected as ${buildDisplayName(me)} (id=${me.id.toString()})`);

  const notifier: Notifier =
    config.botToken && config.notifyChatId
      ? (() => {
          logger.info(`Using Telegram Bot API notifier (chat_id=${config.notifyChatId})`);
          return new BotApiNotifier(config.botToken, config.notifyChatId);
        })()
      : (() => {
          logger.info("Using Saved Messages ('me') notifier");
          return new SavedMessagesNotifier(client);
        })();

  const startupLines: string[] = [];

  for (const rawTarget of config.targetUsers) {
    try {
      const entity = await client.getEntity(resolveEntityIdentifier(rawTarget));
      if (!(entity instanceof Api.User)) {
        logger.warn(`Skipping ${rawTarget}: resolved entity is not a User (${entity.className})`);
        continue;
      }

      const tracked: TrackedUser = {
        userId: entity.id.toString(),
        displayName: buildDisplayName(entity),
        username: entity.username,
      };
      const { initialOnline, statusLabel } = extractInitialStatus(entity);
      tracker.registerUser(tracked, initialOnline);

      logger.info(
        `Tracking ${tracked.displayName} (id=${tracked.userId}) | initial status: ${statusLabel}`
      );
      if (initialOnline === null) {
        logger.warn(
          `Exact online status for ${tracked.displayName} is currently hidden. ` +
            "Alerts only work when both accounts allow Last Seen visibility."
        );
      }

      const handle = tracked.username ? `@${tracked.username}` : tracked.userId;
      startupLines.push(
        `• <b>${escapeHtml(tracked.displayName)}</b> (${escapeHtml(handle)}) — <code>${escapeHtml(statusLabel)}</code>`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error(`Failed to resolve target ${JSON.stringify(rawTarget)}: ${msg}`);
    }
  }

  if (tracker.trackedCount === 0) {
    throw new Error("No valid target users could be resolved. Check TARGET_USERS.");
  }

  client.addEventHandler(async (event: UserUpdateEvent) => {
    const userId = event.userId?.toString();
    if (!userId || !tracker.hasUser(userId)) {
      return;
    }

    let isOnline: boolean | null = null;
    if (event.status instanceof Api.UserStatusOnline) {
      isOnline = true;
    } else if (event.status instanceof Api.UserStatusOffline) {
      isOnline = false;
    }

    if (isOnline === null) {
      return;
    }

    const message = tracker.handleStatusChange(userId, isOnline);
    if (!message) {
      return;
    }

    const user = tracker.getUser(userId);
    logger.info(
      `Presence transition for ${user?.displayName ?? userId} (id=${userId}): online=${isOnline}`
    );

    try {
      await notifier.send(message);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      logger.error(`Failed to send notification: ${errMsg}`);
    }
  }, new UserUpdate({}));

  if (config.notifyOnStartup) {
    const startupMsg = `🚀 <b>Telegram Online Notifier started</b>\n${startupLines.join("\n")}`;
    try {
      await notifier.send(startupMsg);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      logger.error(`Failed to send startup notification: ${errMsg}`);
    }
  }

  logger.info(`Listening for presence updates on ${tracker.trackedCount} target(s)...`);

  // Keep process alive while Teleproto handles updates and auto-reconnects.
  await new Promise<void>(() => {
    // Resolved via SIGINT/SIGTERM shutdown handler.
  });
}
