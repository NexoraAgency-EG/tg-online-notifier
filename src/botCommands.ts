import { Logger } from "./logger";
import { escapeHtml, formatUserLabelHtml, TrackedUser } from "./tracker";

export interface BotCommandContext {
  listTargets(): Array<{ user: TrackedUser; isOnline: boolean | null }>;
  addTarget(target: string): Promise<string>;
  removeTarget(target: string): Promise<string>;
  isPaused(): boolean;
  setPaused(paused: boolean): void;
  getSummary(): string;
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    chat?: { id?: number | string };
    text?: string;
  };
}

interface GetUpdatesResponse {
  ok: boolean;
  result?: TelegramUpdate[];
  description?: string;
}

/**
 * Parses and executes a Telegram bot command, returning an HTML reply string
 * (or null when the message is not a command).
 */
export async function dispatchBotCommand(
  rawText: string,
  ctx: BotCommandContext
): Promise<string | null> {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith("/")) {
    return null;
  }

  const [rawCmd, ...rest] = trimmed.split(/\s+/);
  const command = rawCmd.split("@")[0].toLowerCase();
  const arg = rest.join(" ").trim();

  if (command === "/start" || command === "/help") {
    return (
      "🤖 <b>tg-online-notifier Commands</b>\n\n" +
      "• /list — Show tracked users &amp; current status\n" +
      "• /status — Alias for /list\n" +
      "• /add &lt;target&gt; — Start tracking @username, +phone, or ID\n" +
      "• /remove &lt;target&gt; — Stop tracking a user\n" +
      "• /pause — Pause presence alerts\n" +
      "• /resume — Resume presence alerts\n" +
      "• /summary — Show today's presence summary"
    );
  }

  if (command === "/list" || command === "/status") {
    const targets = ctx.listTargets();
    const pausedLine = ctx.isPaused() ? "\n⏸ <i>Alerts are currently paused</i>" : "";
    if (targets.length === 0) {
      return `📋 <b>Tracked Users (0)</b>\nNo users currently tracked.${pausedLine}`;
    }

    const lines = targets.map(({ user, isOnline }) => {
      const badge =
        isOnline === true ? "🟢 online" : isOnline === false ? "⚪ offline" : "⚠️ hidden";
      return `• ${formatUserLabelHtml(user)} — <code>${badge}</code>`;
    });

    return `📋 <b>Tracked Users (${targets.length})</b>\n${lines.join("\n")}${pausedLine}`;
  }

  if (command === "/add") {
    if (!arg) {
      return "Usage: <code>/add @username</code> (or phone number / numeric ID)";
    }
    return ctx.addTarget(arg);
  }

  if (command === "/remove") {
    if (!arg) {
      return "Usage: <code>/remove @username</code> (or numeric ID)";
    }
    return ctx.removeTarget(arg);
  }

  if (command === "/pause") {
    ctx.setPaused(true);
    return "⏸ Presence alerts <b>paused</b>. Send /resume to re-enable.";
  }

  if (command === "/resume") {
    ctx.setPaused(false);
    return "▶️ Presence alerts <b>resumed</b>.";
  }

  if (command === "/summary") {
    return ctx.getSummary();
  }

  return `Unknown command <code>${escapeHtml(command)}</code>. Send /help for available commands.`;
}

export interface BotCommandLoopHandle {
  stop(): void;
}

/**
 * Starts long-polling Bot API getUpdates for authorized commands from notifyChatId.
 */
export function startBotCommandLoop(
  botToken: string,
  authorizedChatId: string,
  ctx: BotCommandContext,
  sendReply: (html: string) => Promise<void>,
  logger: Logger
): BotCommandLoopHandle {
  let stopped = false;
  let offset = 0;
  let activeController: AbortController | null = null;
  const baseUrl = `https://api.telegram.org/bot${botToken}/getUpdates`;

  const poll = async () => {
    logger.info("Interactive Bot API command listener enabled (/help, /list, /add, /remove, /pause, /summary)");
    while (!stopped) {
      activeController = new AbortController();
      const timeoutHandle = setTimeout(() => activeController?.abort(), 35_000);
      try {
        const res = await fetch(baseUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            offset,
            timeout: 25,
            allowed_updates: ["message"],
          }),
          signal: activeController.signal,
        });

        if (res.status === 409) {
          logger.warn(
            "Bot API getUpdates returned 409 Conflict (another poller or webhook is active). Retrying in 30s..."
          );
          await new Promise((r) => setTimeout(r, 30_000));
          continue;
        }

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = (await res.json()) as GetUpdatesResponse;
        if (!data.ok || !Array.isArray(data.result)) {
          throw new Error(data.description ?? "Invalid getUpdates response");
        }

        for (const update of data.result) {
          offset = Math.max(offset, update.update_id + 1);
          const chatId = update.message?.chat?.id;
          const text = update.message?.text;
          if (chatId === undefined || !text) {
            continue;
          }

          if (String(chatId) !== String(authorizedChatId)) {
            logger.warn(`Ignored unauthorized bot command from chat_id=${String(chatId)}`);
            continue;
          }

          const reply = await dispatchBotCommand(text, ctx);
          if (reply) {
            await sendReply(reply);
          }
        }
      } catch (err) {
        if (stopped) {
          break;
        }
        const isAbort = err instanceof Error && err.name === "AbortError";
        if (!isAbort) {
          const msg = err instanceof Error ? err.message : String(err);
          logger.debug(`Bot command poll error: ${msg}`);
          await new Promise((r) => setTimeout(r, 5_000));
        }
      } finally {
        clearTimeout(timeoutHandle);
        activeController = null;
      }
    }
  };

  void poll();

  return {
    stop() {
      stopped = true;
      activeController?.abort();
    },
  };
}
