import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { BotCommandContext, dispatchBotCommand } from "../src/botCommands";
import { PresenceHistoryStore } from "../src/history";
import { htmlToPlainText, WebhookNotifier } from "../src/notifier";
import {
  isWithinQuietHours,
  parseDailyTime,
  parseQuietHours,
  parseQuietHoursMode,
} from "../src/quietHours";
import { StatusTracker } from "../src/tracker";

describe("quietHours", () => {
  it("parses overnight and same-day quiet windows", () => {
    const overnight = parseQuietHours("23:00-07:00");
    assert.ok(overnight);
    assert.equal(isWithinQuietHours(new Date("2026-12-15T23:30:00Z"), overnight, "UTC"), true);
    assert.equal(isWithinQuietHours(new Date("2026-12-15T06:59:00Z"), overnight, "UTC"), true);
    assert.equal(isWithinQuietHours(new Date("2026-12-15T12:00:00Z"), overnight, "UTC"), false);

    // 06:30 UTC == 08:30 UTC+2 -> outside 01:00-08:00 local window
    const localWindow = parseQuietHours("01:00-08:00");
    assert.equal(isWithinQuietHours(new Date("2026-12-15T06:30:00Z"), localWindow, "UTC+2"), false);
    assert.equal(isWithinQuietHours(new Date("2026-12-15T00:30:00Z"), localWindow, "UTC+2"), true);
  });

  it("validates quiet hours mode and daily summary time", () => {
    assert.equal(parseQuietHoursMode("silent"), "silent");
    assert.equal(parseQuietHoursMode("MUTE"), "mute");
    assert.throws(() => parseQuietHoursMode("loud"), /Invalid QUIET_HOURS_MODE/);
    assert.equal(parseDailyTime("23:55"), 23 * 60 + 55);
    assert.throws(() => parseDailyTime("25:00"), /Invalid HH:MM/);
  });
});

describe("PresenceHistoryStore", () => {
  it("tracks sessions and formats daily summary", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tg-notifier-test-"));
    const historyPath = path.join(tmpDir, "history.json");
    try {
      const store = new PresenceHistoryStore(historyPath, "UTC");
      const user = { userId: "10", displayName: "Nour", username: "nour_dev" };
      const t1 = new Date("2026-12-15T10:00:00.000Z");
      const t2 = new Date("2026-12-15T10:05:30.000Z");

      store.recordOnline(user, t1);
      store.recordOffline(user, t2);

      // Re-load from disk to verify persistence
      const reloaded = new PresenceHistoryStore(historyPath, "UTC");
      const summary = reloaded.formatDailySummaryHtml(t2);
      assert.match(summary, /Daily Presence Summary \(2026-12-15\)/);
      assert.match(summary, /Sessions: <code>1<\/code>/);
      assert.match(summary, /5m 30s/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("WebhookNotifier & htmlToPlainText", () => {
  it("strips HTML and formats Discord, Slack, and generic webhook payloads", () => {
    const plain = htmlToPlainText("🟢 <b>Amr &amp; Co</b> is &lt;online&gt;");
    assert.equal(plain, "🟢 Amr & Co is <online>");

    const discord = new WebhookNotifier("https://discord.com/api/webhooks/123/abc");
    assert.deepEqual(discord.buildPayload("<b>Hello</b>"), { content: "Hello" });

    const slack = new WebhookNotifier("https://hooks.slack.com/services/T00/B00/XXX");
    assert.deepEqual(slack.buildPayload("<b>Hello</b>"), { text: "Hello" });

    const generic = new WebhookNotifier("https://n8n.example.com/webhook/tg");
    const payload = generic.buildPayload("<b>Hello</b>", {
      eventType: "online",
      silent: true,
      timestamp: "2026-12-15T10:00:00.000Z",
    });
    assert.equal(payload.service, "tg-online-notifier");
    assert.equal(payload.event, "online");
    assert.equal(payload.silent, true);
    assert.equal(payload.message, "Hello");
  });
});

describe("botCommands & StatusTracker.unregisterUser", () => {
  it("dispatches bot commands and dynamically unregisters users", async () => {
    const tracker = new StatusTracker();
    tracker.registerUser(
      { userId: "77", displayName: "Demo", username: "demo_user", sourceIdentifier: "@demo_user" },
      true
    );

    let paused = false;
    const ctx: BotCommandContext = {
      listTargets: () => tracker.listUsers(),
      addTarget: async (t) => `added:${t}`,
      removeTarget: async (t) => (tracker.unregisterUser(t) ? `removed:${t}` : `missing:${t}`),
      isPaused: () => paused,
      setPaused: (v) => {
        paused = v;
      },
      getSummary: () => "summary-ok",
    };

    assert.equal(await dispatchBotCommand("plain text", ctx), null);
    assert.match((await dispatchBotCommand("/help", ctx)) ?? "", /tg-online-notifier Commands/);
    assert.match((await dispatchBotCommand("/list@my_bot", ctx)) ?? "", /🟢 online/);
    assert.equal(await dispatchBotCommand("/add @alice", ctx), "added:@alice");
    assert.match((await dispatchBotCommand("/pause", ctx)) ?? "", /paused/);
    assert.equal(paused, true);
    assert.match((await dispatchBotCommand("/resume", ctx)) ?? "", /resumed/);
    assert.equal(paused, false);
    assert.equal(await dispatchBotCommand("/summary", ctx), "summary-ok");
    assert.equal(await dispatchBotCommand("/remove @demo_user", ctx), "removed:@demo_user");
    assert.equal(tracker.trackedCount, 0);
  });
});
