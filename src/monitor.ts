import http from "node:http";
import { Api, TelegramClient } from "teleproto";
import { UserUpdate, UserUpdateEvent } from "teleproto/events/UserUpdate";
import { LogLevel as TeleprotoLogLevel } from "teleproto/extensions/Logger";
import { StringSession } from "teleproto/sessions";
import { BotCommandLoopHandle, startBotCommandLoop } from "./botCommands";
import { AppConfig, formatTimestampInTimezone, updateEnvTargetUsers } from "./config";
import { DashboardTargetRow, startHealthServer } from "./healthServer";
import { PresenceHistoryStore } from "./history";
import { getMessages } from "./i18n";
import { Logger } from "./logger";
import {
  BotApiNotifier,
  CompositeNotifier,
  Notifier,
  SavedMessagesNotifier,
  WebhookNotifier,
} from "./notifier";
import { getLocalTimeParts, isWithinQuietHours } from "./quietHours";
import { buildUserDisplayName, extractUserStatus, resolveEntityIdentifier } from "./telegramHelpers";
import { escapeHtml, formatDuration, StatusTracker, TrackedUser } from "./tracker";

function mapTeleprotoLogLevel(level: AppConfig["logLevel"]): TeleprotoLogLevel {
  if (level === "DEBUG") return TeleprotoLogLevel.DEBUG;
  if (level === "WARN") return TeleprotoLogLevel.WARN;
  if (level === "ERROR") return TeleprotoLogLevel.ERROR;
  return TeleprotoLogLevel.INFO;
}

/**
 * Starts the event-driven Teleproto client, health/dashboard server, bot command listener,
 * and optional daily summary scheduler.
 */
export async function runMonitor(config: AppConfig): Promise<void> {
  const logger = new Logger(config.logLevel, "monitor");
  const msgs = getMessages(config.locale);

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
  let isPaused = false;
  let healthServer: http.Server | undefined;
  let botCommandLoop: BotCommandLoopHandle | undefined;
  let summaryTimer: NodeJS.Timeout | undefined;

  const tracker = new StatusTracker({
    cooldownSeconds: config.cooldownSeconds,
    notifyOffline: config.notifyOffline,
    notifyOncePerDay: config.notifyOncePerDay,
    mutualOnlineAlert: config.mutualOnlineAlert,
    timezone: config.timezone,
    locale: config.locale,
  });

  const history = new PresenceHistoryStore(
    config.enableDailySummary || config.enableBotCommands || config.enableDashboard
      ? config.historyFile
      : null,
    config.timezone,
    config.locale
  );

  let activeNotifier: Notifier | undefined;

  const resolveAndRegister = async (
    rawTarget: string
  ): Promise<{ tracked: TrackedUser; statusLabel: string; initialOnline: boolean | null }> => {
    const entity = await client.getEntity(resolveEntityIdentifier(rawTarget));
    if (!(entity instanceof Api.User)) {
      throw new Error(`Resolved entity is not a User (${entity.className})`);
    }
    const tracked: TrackedUser = {
      userId: entity.id.toString(),
      displayName: buildUserDisplayName(entity),
      username: entity.username,
      sourceIdentifier: rawTarget,
    };
    const { initialOnline, statusLabel } = extractUserStatus(entity);
    tracker.registerUser(tracked, initialOnline);
    return { tracked, statusLabel, initialOnline };
  };

  const buildTargetRow = (user: TrackedUser, isOnline: boolean | null, now: Date): DashboardTargetRow => {
    const statsMap = history.getTodayStatsMap(now);
    const st = statsMap.get(user.userId);
    return {
      userId: user.userId,
      displayName: user.displayName,
      username: user.username,
      status: isOnline === true ? "online" : isOnline === false ? "offline" : "hidden",
      sessionsToday: st?.sessionsCount ?? 0,
      totalOnlineFormatted: formatDuration(st?.totalOnlineSeconds ?? 0),
      lastSeenFormatted: st?.lastSeenAt
        ? formatTimestampInTimezone(new Date(st.lastSeenAt), config.timezone)
        : undefined,
      timelineSegments: st?.timelineSegments ?? [],
    };
  };

  if (config.enableHealthServer) {
    healthServer = startHealthServer(
      config.host,
      config.port,
      {
        getSnapshot: () => {
          const now = new Date();
          const targets = tracker.listUsers().map(({ user, isOnline }) => buildTargetRow(user, isOnline, now));
          return {
            connected: isConnected,
            paused: isPaused,
            trackedTargets: tracker.trackedCount,
            onlineTargets: tracker.onlineCount,
            timezone: config.timezone,
            locale: config.locale,
            quietHours: config.quietHours?.raw ?? null,
            targets,
            recentEvents: history.getRecentEvents(20),
          };
        },
        setPaused: (paused: boolean) => {
          isPaused = paused;
          logger.info(`Presence alerts ${paused ? "paused" : "resumed"} via dashboard`);
        },
        sendSummary: async () => {
          if (!activeNotifier) {
            throw new Error("Notifier is not ready yet");
          }
          const now = new Date();
          await activeNotifier.send(history.formatDailySummaryHtml(now), {
            eventType: "summary",
            timestamp: now.toISOString(),
          });
        },
        exportCsv: () => history.exportCsv(new Date()),
        addTarget: async (rawTarget: string) => {
          if (!isConnected) {
            throw new Error("Telegram client is not connected yet");
          }
          const { tracked, initialOnline } = await resolveAndRegister(rawTarget);
          updateEnvTargetUsers(config.envFilePath, tracker.getSourceIdentifiers());
          logger.info(`Added target via dashboard: ${tracked.displayName} (${tracked.userId})`);
          return buildTargetRow(tracked, initialOnline, new Date());
        },
        removeTarget: async (identifier: string) => {
          const removed = tracker.unregisterUser(identifier);
          if (!removed) {
            return false;
          }
          updateEnvTargetUsers(config.envFilePath, tracker.getSourceIdentifiers());
          logger.info(`Removed target via dashboard: ${removed.displayName} (${removed.userId})`);
          return true;
        },
      },
      logger,
      {
        enableDashboard: config.enableDashboard,
        dashboardToken: config.dashboardToken,
      }
    );
  }

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    isConnected = false;
    botCommandLoop?.stop();
    if (summaryTimer) {
      clearInterval(summaryTimer);
    }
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
  logger.info(`Connected as ${buildUserDisplayName(me)} (id=${me.id.toString()})`);

  const primaryNotifier: Notifier =
    config.botToken && config.notifyChatId
      ? (() => {
          logger.info(`Using Telegram Bot API notifier (chat_id=${config.notifyChatId})`);
          return new BotApiNotifier(config.botToken, config.notifyChatId);
        })()
      : (() => {
          logger.info("Using Saved Messages ('me') notifier");
          return new SavedMessagesNotifier(client);
        })();

  const webhookNotifier = config.webhookUrl
    ? (() => {
        logger.info("Secondary Webhook notifier enabled");
        return new WebhookNotifier(config.webhookUrl);
      })()
    : undefined;

  const notifier = new CompositeNotifier(primaryNotifier, webhookNotifier, logger);
  activeNotifier = notifier;

  const startupLines: string[] = [];

  for (const rawTarget of config.targetUsers) {
    try {
      const { tracked, statusLabel, initialOnline } = await resolveAndRegister(rawTarget);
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

    const transition = tracker.handleStatusEvent(userId, isOnline);
    if (!transition) {
      return;
    }

    if (transition.isOnline) {
      history.recordOnline(transition.user, transition.timestamp);
    } else {
      history.recordOffline(transition.user, transition.timestamp);
    }

    if (isPaused) {
      return;
    }

    const inQuietHours = isWithinQuietHours(transition.timestamp, config.quietHours, config.timezone);
    if (inQuietHours && config.quietHoursMode === "mute") {
      logger.debug(`Muted alert for ${transition.user.displayName} (quiet hours)`);
      return;
    }

    const silent = inQuietHours && config.quietHoursMode === "silent";

    if (transition.shouldNotify) {
      logger.info(
        `Presence transition for ${transition.user.displayName} (id=${userId}): online=${isOnline}`
      );
      try {
        await notifier.send(transition.message, {
          silent,
          eventType: transition.isOnline ? "online" : "offline",
          user: transition.user,
          durationSeconds: transition.durationSeconds,
          timestamp: transition.timestamp.toISOString(),
        });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        logger.error(`Failed to send notification: ${errMsg}`);
      }
    }

    if (transition.mutualOnlineMessage) {
      try {
        await notifier.send(transition.mutualOnlineMessage, {
          silent,
          eventType: "online",
          timestamp: transition.timestamp.toISOString(),
        });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        logger.error(`Failed to send mutual-online alert: ${errMsg}`);
      }
    }
  }, new UserUpdate({}));

  if (config.enableBotCommands && config.botToken && config.notifyChatId) {
    const botReplyNotifier = new BotApiNotifier(config.botToken, config.notifyChatId);
    botCommandLoop = startBotCommandLoop(
      config.botToken,
      config.notifyChatId,
      {
        listTargets: () => tracker.listUsers(),
        addTarget: async (rawTarget: string) => {
          try {
            const { tracked, statusLabel } = await resolveAndRegister(rawTarget);
            updateEnvTargetUsers(config.envFilePath, tracker.getSourceIdentifiers());
            logger.info(`Added target via bot command: ${tracked.displayName} (${tracked.userId})`);
            return `✅ Now tracking <b>${escapeHtml(tracked.displayName)}</b> — <code>${escapeHtml(statusLabel)}</code>`;
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            return `❌ Could not add <code>${escapeHtml(rawTarget)}</code>: ${escapeHtml(msg)}`;
          }
        },
        removeTarget: async (identifier: string) => {
          const removed = tracker.unregisterUser(identifier);
          if (!removed) {
            return `⚠️ Target <code>${escapeHtml(identifier)}</code> is not in the tracked list.`;
          }
          updateEnvTargetUsers(config.envFilePath, tracker.getSourceIdentifiers());
          logger.info(`Removed target via bot command: ${removed.displayName} (${removed.userId})`);
          return `🗑 Stopped tracking <b>${escapeHtml(removed.displayName)}</b>.`;
        },
        isPaused: () => isPaused,
        setPaused: (paused: boolean) => {
          isPaused = paused;
          logger.info(`Presence alerts ${paused ? "paused" : "resumed"} via bot command`);
        },
        getSummary: () => history.formatDailySummaryHtml(new Date()),
      },
      (html) => botReplyNotifier.send(html),
      logger
    );
  }

  if (config.enableDailySummary) {
    let lastSentDateKey = "";
    summaryTimer = setInterval(() => {
      const now = new Date();
      const { dateKey, minutesOfDay } = getLocalTimeParts(now, config.timezone);
      if (dateKey !== lastSentDateKey && minutesOfDay >= config.dailySummaryMinutes) {
        lastSentDateKey = dateKey;
        const summaryHtml = history.formatDailySummaryHtml(now);
        void notifier
          .send(summaryHtml, {
            eventType: "summary",
            timestamp: now.toISOString(),
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : String(err);
            logger.error(`Failed to send daily summary: ${msg}`);
          });
      }
    }, 30_000);
    summaryTimer.unref();
  }

  if (config.notifyOnStartup) {
    const startupMsg = `${msgs.startupHeader}\n${startupLines.join("\n")}`;
    try {
      await notifier.send(startupMsg, {
        eventType: "startup",
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      logger.error(`Failed to send startup notification: ${errMsg}`);
    }
  }

  logger.info(`Listening for presence updates on ${tracker.trackedCount} target(s)...`);

  await new Promise<void>(() => {
    // Resolved via SIGINT/SIGTERM shutdown handler.
  });
}
