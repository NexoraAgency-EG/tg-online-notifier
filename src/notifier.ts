import { TelegramClient } from "teleproto";
import { Logger } from "./logger";
import { TrackedUser } from "./tracker";

export interface NotifyOptions {
  silent?: boolean;
  eventType?: "online" | "offline" | "startup" | "summary" | "test" | "command";
  user?: TrackedUser;
  durationSeconds?: number;
  timestamp?: string;
}

export interface Notifier {
  send(htmlMessage: string, options?: NotifyOptions): Promise<void>;
}

export function htmlToPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(?:b|strong|i|em|code|pre|u|s|a)(?:\s+[^>]*)?>/gi, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
}

export class BotApiNotifier implements Notifier {
  private readonly url: string;

  constructor(
    botToken: string,
    private readonly chatId: string,
    private readonly timeoutMs = 10_000
  ) {
    this.url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  }

  async send(htmlMessage: string, options?: NotifyOptions): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(this.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: this.chatId,
          text: htmlMessage,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          disable_notification: Boolean(options?.silent),
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Telegram Bot API HTTP ${res.status}: ${body}`);
      }
    } finally {
      clearTimeout(timer);
    }
  }
}

export class SavedMessagesNotifier implements Notifier {
  constructor(private readonly client: TelegramClient) {}

  async send(htmlMessage: string, options?: NotifyOptions): Promise<void> {
    await this.client.sendMessage("me", {
      message: htmlMessage,
      parseMode: "html",
      silent: Boolean(options?.silent),
    });
  }
}

export class WebhookNotifier implements Notifier {
  constructor(
    private readonly webhookUrl: string,
    private readonly timeoutMs = 10_000
  ) {}

  buildPayload(htmlMessage: string, options?: NotifyOptions): Record<string, unknown> {
    const plainText = htmlToPlainText(htmlMessage);
    const lowerUrl = this.webhookUrl.toLowerCase();

    if (lowerUrl.includes("discord.com/api/webhooks/") || lowerUrl.includes("discordapp.com/api/webhooks/")) {
      return { content: plainText };
    }
    if (lowerUrl.includes("hooks.slack.com/")) {
      return { text: plainText };
    }

    return {
      service: "tg-online-notifier",
      event: options?.eventType ?? "notification",
      silent: Boolean(options?.silent),
      timestamp: options?.timestamp ?? new Date().toISOString(),
      user: options?.user ?? null,
      durationSeconds: options?.durationSeconds ?? null,
      message: plainText,
      htmlMessage,
    };
  }

  async send(htmlMessage: string, options?: NotifyOptions): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(this.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(this.buildPayload(htmlMessage, options)),
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Webhook HTTP ${res.status}: ${body}`);
      }
    } finally {
      clearTimeout(timer);
    }
  }
}

export class CompositeNotifier implements Notifier {
  constructor(
    private readonly primary: Notifier,
    private readonly secondary?: Notifier,
    private readonly logger?: Logger
  ) {}

  async send(htmlMessage: string, options?: NotifyOptions): Promise<void> {
    await this.primary.send(htmlMessage, options);
    if (!this.secondary) {
      return;
    }
    try {
      await this.secondary.send(htmlMessage, options);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger?.warn(`Secondary webhook delivery failed: ${msg}`);
    }
  }
}
