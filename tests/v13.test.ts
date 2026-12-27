import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderDashboardHtml } from "../src/dashboardHtml";
import { startHealthServer } from "../src/healthServer";
import { PresenceHistoryStore } from "../src/history";
import { parseLocale } from "../src/i18n";
import { Logger } from "../src/logger";
import { StatusTracker } from "../src/tracker";

describe("v1.3.0 i18n, once-per-day, and mutual-online", () => {
  it("supports Arabic and English locales", () => {
    assert.equal(parseLocale("en"), "en");
    assert.equal(parseLocale("AR"), "ar");
    assert.throws(() => parseLocale("fr"), /Invalid LOCALE/);

    const tracker = new StatusTracker({ locale: "ar", notifyOffline: true, timezone: "UTC" });
    tracker.registerUser({ userId: "1", displayName: "نور" }, false);

    const t1 = new Date("2026-12-27T10:00:00Z");
    const online = tracker.handleStatusChange("1", true, t1);
    assert.ok(online);
    assert.match(online, /متصلاً الآن/);

    const t2 = new Date("2026-12-27T10:02:00Z");
    const offline = tracker.handleStatusChange("1", false, t2);
    assert.ok(offline);
    assert.match(offline, /غير متصل/);
    assert.match(offline, /مدة التواجد/);
  });

  it("enforces NOTIFY_ONCE_PER_DAY and resets on next local day", () => {
    const tracker = new StatusTracker({
      cooldownSeconds: 0,
      notifyOncePerDay: true,
      timezone: "UTC",
    });
    tracker.registerUser({ userId: "1", displayName: "User" }, false);

    const day1Morning = new Date("2026-12-27T08:00:00Z");
    assert.ok(tracker.handleStatusChange("1", true, day1Morning));
    tracker.handleStatusChange("1", false, new Date("2026-12-27T08:05:00Z"));

    // Second login same day -> suppressed
    assert.equal(tracker.handleStatusChange("1", true, new Date("2026-12-27T14:00:00Z")), null);
    tracker.handleStatusChange("1", false, new Date("2026-12-27T14:05:00Z"));

    // Next day -> notified again
    assert.ok(tracker.handleStatusChange("1", true, new Date("2026-12-28T09:00:00Z")));
  });

  it("emits mutualOnlineMessage when 2+ users overlap online", () => {
    const tracker = new StatusTracker({ mutualOnlineAlert: true, timezone: "UTC" });
    tracker.registerUser({ userId: "1", displayName: "Alice" }, false);
    tracker.registerUser({ userId: "2", displayName: "Bob" }, false);
    tracker.registerUser({ userId: "3", displayName: "Charlie" }, false);

    const ev1 = tracker.handleStatusEvent("1", true, new Date("2026-12-27T10:00:00Z"));
    assert.equal(ev1?.mutualOnlineMessage, undefined);

    const ev2 = tracker.handleStatusEvent("2", true, new Date("2026-12-27T10:01:00Z"));
    assert.ok(ev2?.mutualOnlineMessage);
    assert.match(ev2.mutualOnlineMessage, /Alice.*Bob/);

    // Third user joins while overlap is already active -> no duplicate mutual alert
    const ev3 = tracker.handleStatusEvent("3", true, new Date("2026-12-27T10:02:00Z"));
    assert.equal(ev3?.mutualOnlineMessage, undefined);

    // Drop back below 2, then overlap again -> fires again
    tracker.handleStatusEvent("2", false, new Date("2026-12-27T10:03:00Z"));
    tracker.handleStatusEvent("3", false, new Date("2026-12-27T10:04:00Z"));
    const ev4 = tracker.handleStatusEvent("2", true, new Date("2026-12-27T10:05:00Z"));
    assert.ok(ev4?.mutualOnlineMessage);
  });

  it("records 24h timeline segments and recent events", () => {
    const store = new PresenceHistoryStore(null, "UTC", "ar");
    const user = { userId: "5", displayName: "Amr", username: "amr" };

    store.recordOnline(user, new Date("2026-12-27T06:00:00Z"));
    store.recordOffline(user, new Date("2026-12-27T12:00:00Z"));

    const segments = store.getTodayTimelineSegments("5", new Date("2026-12-27T13:00:00Z"));
    assert.equal(segments.length, 1);
    assert.equal(segments[0].startPct, 25);
    assert.equal(segments[0].widthPct, 25);
    assert.equal(segments[0].label, "06:00–12:00");

    const recent = store.getRecentEvents(10);
    assert.equal(recent.length, 2);
    assert.equal(recent[0].eventType, "offline");
    assert.equal(recent[0].durationFormatted, "6h");
    assert.equal(recent[1].eventType, "online");

    const arSummary = store.formatDailySummaryHtml(new Date("2026-12-27T13:00:00Z"));
    assert.match(arSummary, /الملخص اليومي للتواجد/);
  });

  it("supports POST /api/targets and DELETE /api/targets/:id on dashboard server", async () => {
    const items = new Map<string, string>();
    const server = startHealthServer(
      "127.0.0.1",
      0,
      {
        getSnapshot: () => ({
          connected: true,
          paused: false,
          trackedTargets: items.size,
          onlineTargets: 0,
          timezone: "UTC",
          locale: "en",
          quietHours: null,
          targets: [],
          recentEvents: [],
        }),
        setPaused: () => {},
        sendSummary: async () => {},
        exportCsv: () => "",
        addTarget: async (t) => {
          items.set("99", t);
          return {
            userId: "99",
            displayName: t,
            status: "offline",
            sessionsToday: 0,
            totalOnlineFormatted: "0s",
            timelineSegments: [],
          };
        },
        removeTarget: async (id) => items.delete(id),
      },
      new Logger("ERROR", "test"),
      { enableDashboard: true, dashboardToken: "tok" }
    );

    await new Promise<void>((resolve) => {
      if (server.listening) resolve();
      else server.once("listening", () => resolve());
    });

    try {
      const addr = server.address();
      assert.ok(addr && typeof addr === "object");
      const base = `http://127.0.0.1:${addr.port}`;

      const createRes = await fetch(`${base}/api/targets`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer tok",
        },
        body: JSON.stringify({ target: "@new_user" }),
      });
      assert.equal(createRes.status, 201);
      assert.equal(items.get("99"), "@new_user");

      const delRes = await fetch(`${base}/api/targets/99`, {
        method: "DELETE",
        headers: { Authorization: "Bearer tok" },
      });
      assert.equal(delRes.status, 200);
      assert.equal(items.has("99"), false);

      const missingRes = await fetch(`${base}/api/targets/99`, {
        method: "DELETE",
        headers: { Authorization: "Bearer tok" },
      });
      assert.equal(missingRes.status, 404);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("renders bilingual EN/AR and RTL controls in Dashboard HTML", () => {
    const html = renderDashboardHtml(false);
    assert.match(html, /toggleLang\(\)/);
    assert.match(html, /المستخدمون المتابعون/);
    assert.match(html, /document\.documentElement\.dir = lang === "ar" \? "rtl" : "ltr"/);
  });
});
