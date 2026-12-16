#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { loadConfig } from "./config";
import { runDoctor } from "./doctor";
import { PresenceHistoryStore } from "./history";
import { runMonitor } from "./monitor";
import { generateSessionInteractive, runInitWizard } from "./setup";

function getPackageVersion(): string {
  try {
    const pkgPath = path.resolve(__dirname, "..", "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as { version?: string };
    return pkg.version ?? "1.0.0";
  } catch {
    return "1.0.0";
  }
}

function printHelp(): void {
  console.log(`
tg-online-notifier v${getPackageVersion()}
Event-driven Telegram online presence notifier powered by Teleproto (MTProto).

Usage:
  tg-online-notifier [command] [options]

Commands:
  start                 Start monitoring target users (default)
  init                  Interactive setup wizard (creates or updates .env)
  doctor                Validate config, Telegram session, and target visibility
  session               Sign in and print a TG_SESSION_STRING
  export-csv            Export recorded presence history to CSV

Options:
  --env <path>          Path to a custom .env file (default: ./.env)
  --out <path>          With 'export-csv': write CSV to file instead of stdout
  --send-test           With 'doctor': send a test notification message
  -h, --help            Show this help message
  -v, --version         Show version number

Examples:
  tg-online-notifier init
  tg-online-notifier doctor --send-test
  tg-online-notifier export-csv --out history.csv
  tg-online-notifier start --env /path/to/.env
  tg-online-notifier session
`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.includes("-h") || args.includes("--help")) {
    printHelp();
    return;
  }

  if (args.includes("-v") || args.includes("--version")) {
    console.log(getPackageVersion());
    return;
  }

  let envPath: string | undefined;
  const envIndex = args.indexOf("--env");
  if (envIndex !== -1) {
    envPath = args[envIndex + 1];
    if (!envPath) {
      throw new Error("--env requires a file path");
    }
  }

  let outPath: string | undefined;
  const outIndex = args.indexOf("--out");
  if (outIndex !== -1) {
    outPath = args[outIndex + 1];
    if (!outPath) {
      throw new Error("--out requires a file path");
    }
  }

  const sendTest = args.includes("--send-test");

  const positional = args.filter((arg, idx) => {
    if (arg === "--env" || arg === "--out" || arg === "--send-test") return false;
    if (envIndex !== -1 && idx === envIndex + 1) return false;
    if (outIndex !== -1 && idx === outIndex + 1) return false;
    return !arg.startsWith("-");
  });

  const command = positional[0] ?? "start";

  if (command === "export-csv") {
    const config = loadConfig({ envPath, requireTargets: false, requireSession: false });
    const store = new PresenceHistoryStore(config.historyFile, config.timezone);
    const csv = store.exportCsv(new Date());
    if (outPath) {
      const resolvedOut = path.resolve(process.cwd(), outPath);
      fs.writeFileSync(resolvedOut, csv, "utf8");
      console.log(`Exported CSV history to ${resolvedOut}`);
    } else {
      process.stdout.write(csv);
    }
    return;
  }

  if (command === "init") {
    await runInitWizard(envPath ?? ".env");
    return;
  }

  if (command === "doctor") {
    const report = await runDoctor({ envPath, sendTest });
    if (!report.authorized || report.targets.every((t) => !t.resolved)) {
      process.exitCode = 1;
    }
    return;
  }

  if (command === "session") {
    if (envPath) {
      dotenv.config({ path: path.resolve(envPath) });
    } else if (fs.existsSync(path.resolve(process.cwd(), ".env"))) {
      dotenv.config({ path: path.resolve(process.cwd(), ".env") });
    }
    const rawId = Number((process.env.TG_API_ID ?? "").trim());
    const apiId = Number.isInteger(rawId) && rawId > 0 ? rawId : undefined;
    const apiHash = (process.env.TG_API_HASH ?? "").trim() || undefined;

    const session = await generateSessionInteractive(apiId, apiHash);
    console.log("\n=== Copy this into your .env as TG_SESSION_STRING ===");
    console.log(session);
    console.log("=== Keep this secret! Anyone with it can access your Telegram account. ===\n");
    return;
  }

  if (command === "start") {
    const config = loadConfig({ envPath });
    await runMonitor(config);
    return;
  }

  throw new Error(`Unknown command: ${command}. Run with --help for usage.`);
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`Error: ${msg}`);
  process.exit(1);
});
