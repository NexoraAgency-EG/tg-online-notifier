import { Api, TelegramClient } from "teleproto";
import { LogLevel as TeleprotoLogLevel } from "teleproto/extensions/Logger";
import { StringSession } from "teleproto/sessions";
import { loadConfig } from "./config";
import { BotApiNotifier, Notifier, SavedMessagesNotifier } from "./notifier";
import { buildUserDisplayName, extractUserStatus, resolveEntityIdentifier } from "./telegramHelpers";

export interface DoctorOptions {
  envPath?: string;
  sendTest?: boolean;
}

export interface TargetCheckResult {
  input: string;
  resolved: boolean;
  displayName?: string;
  userId?: string;
  visibility: "visible" | "hidden" | "error";
  detail: string;
}

export interface DoctorReport {
  configOk: boolean;
  authorized: boolean;
  accountLabel?: string;
  notifierMode: "bot-api" | "saved-messages";
  targets: TargetCheckResult[];
  testAlertSent: boolean;
}

/**
 * Validates .env configuration, Telegram authorization, target visibility,
 * and optionally sends a test notification.
 */
export async function runDoctor(options: DoctorOptions = {}): Promise<DoctorReport> {
  const config = loadConfig({ envPath: options.envPath });

  const client = new TelegramClient(
    new StringSession(config.sessionString),
    config.apiId,
    config.apiHash,
    { connectionRetries: 3, retryDelay: 2000 }
  );
  client.setLogLevel(TeleprotoLogLevel.ERROR);

  const report: DoctorReport = {
    configOk: true,
    authorized: false,
    notifierMode: config.botToken && config.notifyChatId ? "bot-api" : "saved-messages",
    targets: [],
    testAlertSent: false,
  };

  console.log("\n=== tg-online-notifier Diagnostics ===\n");
  console.log("✔ Configuration (.env) loaded and validated");
  console.log(
    `✔ Notification mode: ${
      report.notifierMode === "bot-api" ? "Telegram Bot API" : "Saved Messages ('me')"
    }`
  );

  await client.connect();
  try {
    const authorized = await client.isUserAuthorized();
    report.authorized = authorized;
    if (!authorized) {
      console.log("✖ Telegram session is NOT authorized. Run: npm run generate-session");
      return report;
    }

    const me = await client.getMe();
    const myName = buildUserDisplayName(me);
    report.accountLabel = `${myName} (id=${me.id.toString()})`;
    console.log(`✔ Connected to Telegram as: ${report.accountLabel}`);

    console.log("\nChecking target users:");
    for (const rawTarget of config.targetUsers) {
      try {
        const entity = await client.getEntity(resolveEntityIdentifier(rawTarget));
        if (!(entity instanceof Api.User)) {
          report.targets.push({
            input: rawTarget,
            resolved: false,
            visibility: "error",
            detail: `Not a user account (${entity.className})`,
          });
          console.log(`  ✖ ${rawTarget}: Not a user account (${entity.className})`);
          continue;
        }

        const displayName = buildUserDisplayName(entity);
        const { initialOnline, statusLabel } = extractUserStatus(entity);
        const visible = initialOnline !== null;

        report.targets.push({
          input: rawTarget,
          resolved: true,
          displayName,
          userId: entity.id.toString(),
          visibility: visible ? "visible" : "hidden",
          detail: statusLabel,
        });

        if (visible) {
          console.log(`  ✔ ${displayName} (${rawTarget}) — status visible (${statusLabel})`);
        } else {
          console.log(
            `  ⚠ ${displayName} (${rawTarget}) — status currently hidden (${statusLabel}). Check Last Seen privacy on both accounts.`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        report.targets.push({
          input: rawTarget,
          resolved: false,
          visibility: "error",
          detail: msg,
        });
        console.log(`  ✖ ${rawTarget}: Failed to resolve (${msg})`);
      }
    }

    if (options.sendTest) {
      const notifier: Notifier =
        config.botToken && config.notifyChatId
          ? new BotApiNotifier(config.botToken, config.notifyChatId)
          : new SavedMessagesNotifier(client);

      await notifier.send(
        "✅ <b>tg-online-notifier test alert</b>\nYour notification delivery is working properly."
      );
      report.testAlertSent = true;
      console.log("\n✔ Test notification sent successfully!");
    } else {
      console.log("\nTip: Run with --send-test to verify alert delivery.");
    }

    console.log("");
    return report;
  } finally {
    await client.disconnect();
  }
}
