import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { TelegramClient } from "teleproto";
import { LogLevel as TeleprotoLogLevel } from "teleproto/extensions/Logger";
import { StringSession } from "teleproto/sessions";

async function promptRequired(
  rl: readline.Interface,
  label: string,
  defaultValue?: string
): Promise<string> {
  while (true) {
    const suffix = defaultValue ? ` [${defaultValue}]` : "";
    const answer = (await rl.question(`${label}${suffix}: `)).trim();
    const resolved = answer || defaultValue || "";
    if (resolved) {
      return resolved;
    }
    console.log("This field is required.");
  }
}

export async function generateSessionInteractive(
  providedApiId?: number,
  providedApiHash?: string
): Promise<string> {
  const rl = readline.createInterface({ input, output });
  try {
    let apiId = providedApiId;
    let apiHash = providedApiHash;

    if (!apiId) {
      const rawId = await promptRequired(rl, "Telegram API ID (from https://my.telegram.org)");
      apiId = Number(rawId);
      if (!Number.isInteger(apiId) || apiId <= 0) {
        throw new Error("TG_API_ID must be a positive integer.");
      }
    }

    if (!apiHash) {
      apiHash = await promptRequired(rl, "Telegram API Hash (from https://my.telegram.org)");
    }

    const client = new TelegramClient(new StringSession(""), apiId, apiHash, {
      connectionRetries: 5,
    });
    client.setLogLevel(TeleprotoLogLevel.WARN);

    await client.start({
      phoneNumber: () => promptRequired(rl, "Phone number (international format, e.g. +2010...)"),
      password: () => promptRequired(rl, "2FA password (if enabled)"),
      phoneCode: () => promptRequired(rl, "Telegram login code"),
      onError: (err) => {
        console.error(`Auth error: ${err.message}`);
      },
    });

    const sessionString = client.session.save() as unknown as string;
    await client.disconnect();
    return sessionString;
  } finally {
    rl.close();
  }
}

export async function runInitWizard(envOutputPath = ".env"): Promise<void> {
  const rl = readline.createInterface({ input, output });
  try {
    console.log("\n=== tg-online-notifier Setup Wizard ===\n");
    console.log("You will need API credentials from https://my.telegram.org -> API development tools.\n");

    const rawApiId = await promptRequired(rl, "TG_API_ID");
    const apiId = Number(rawApiId);
    if (!Number.isInteger(apiId) || apiId <= 0) {
      throw new Error("TG_API_ID must be a positive integer.");
    }
    const apiHash = await promptRequired(rl, "TG_API_HASH");
    const targets = await promptRequired(
      rl,
      "TARGET_USERS (comma-separated @username, +phone, or numeric ID)"
    );

    const botToken = (
      await rl.question("BOT_TOKEN (optional from @BotFather, Enter to use Saved Messages): ")
    ).trim();
    let notifyChatId = "";
    if (botToken) {
      notifyChatId = await promptRequired(rl, "NOTIFY_CHAT_ID (your chat ID from @userinfobot)");
    }

    const notifyOfflineAns = (await rl.question("Notify when target goes offline too? (y/N): "))
      .trim()
      .toLowerCase();
    const notifyOffline = notifyOfflineAns === "y" || notifyOfflineAns === "yes";

    const timezone =
      (await rl.question("TIMEZONE (e.g. Africa/Cairo, UTC+2, or Enter for UTC): ")).trim() ||
      "UTC";

    rl.close();

    console.log("\nSigning in to Telegram to generate TG_SESSION_STRING...\n");
    const sessionString = await generateSessionInteractive(apiId, apiHash);

    const envLines = [
      `TG_API_ID=${apiId}`,
      `TG_API_HASH=${apiHash}`,
      `TG_SESSION_STRING=${sessionString}`,
      `TARGET_USERS=${targets}`,
      `BOT_TOKEN=${botToken}`,
      `NOTIFY_CHAT_ID=${notifyChatId}`,
      `NOTIFY_OFFLINE=${notifyOffline}`,
      "NOTIFY_ON_STARTUP=true",
      "COOLDOWN_SECONDS=60",
      `TIMEZONE=${timezone}`,
      "LOG_LEVEL=INFO",
      "ENABLE_HEALTH_SERVER=true",
      "PORT=3000",
      "HOST=0.0.0.0",
      "",
    ];

    const resolvedOut = path.resolve(process.cwd(), envOutputPath);
    fs.writeFileSync(resolvedOut, envLines.join("\n"), { encoding: "utf8", mode: 0o600 });

    console.log(`\n✅ Configuration saved to ${resolvedOut}`);
    console.log("Start the monitor with: tg-online-notifier start (or npm start)\n");
  } finally {
    rl.close();
  }
}
