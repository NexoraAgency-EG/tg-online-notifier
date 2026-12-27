/**
 * Public library exports for programmatic usage of tg-online-notifier.
 */
export {
  loadConfig,
  parseBool,
  parseTargetUsers,
  validateTimezone,
  formatTimestampInTimezone,
  updateEnvTargetUsers,
} from "./config";
export type { AppConfig, LoadConfigOptions } from "./config";
export { Logger, normalizeLogLevel } from "./logger";
export type { LogLevel } from "./logger";
export {
  BotApiNotifier,
  SavedMessagesNotifier,
  WebhookNotifier,
  CompositeNotifier,
  htmlToPlainText,
} from "./notifier";
export type { Notifier, NotifyOptions } from "./notifier";
export { StatusTracker, escapeHtml, formatDuration, formatUserLabelHtml } from "./tracker";
export type { StatusTrackerOptions, StatusTransition, TrackedUser } from "./tracker";
export { getMessages, parseLocale } from "./i18n";
export type { Locale, Messages } from "./i18n";
export { PresenceHistoryStore } from "./history";
export type {
  ActivityInterval,
  DailyUserStats,
  RecentActivityEvent,
  TimelineSegment,
} from "./history";
export {
  parseQuietHours,
  parseQuietHoursMode,
  parseDailyTime,
  getLocalTimeParts,
  isWithinQuietHours,
} from "./quietHours";
export type { QuietHoursMode, QuietHoursWindow } from "./quietHours";
export { dispatchBotCommand, startBotCommandLoop } from "./botCommands";
export type { BotCommandContext, BotCommandLoopHandle } from "./botCommands";
export { runMonitor } from "./monitor";
export { runDoctor } from "./doctor";
export type { DoctorOptions, DoctorReport } from "./doctor";
export { startHealthServer, isDashboardAuthorized } from "./healthServer";
export type {
  DashboardTargetRow,
  HealthServerHandlers,
  HealthServerOptions,
  HealthSnapshot,
} from "./healthServer";
export { renderDashboardHtml } from "./dashboardHtml";
