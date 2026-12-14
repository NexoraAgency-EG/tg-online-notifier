import { TelegramClient } from "teleproto";

export interface Notifier {
  send(htmlMessage: string): Promise<void>;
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

  async send(htmlMessage: string): Promise<void> {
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

  async send(htmlMessage: string): Promise<void> {
    await this.client.sendMessage("me", {
      message: htmlMessage,
      parseMode: "html",
    });
  }
}
