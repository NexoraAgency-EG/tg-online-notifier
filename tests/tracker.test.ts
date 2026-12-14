import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatDuration, StatusTracker } from "../src/tracker";

describe("formatDuration", () => {
  it("formats seconds, minutes, and hours cleanly", () => {
    assert.equal(formatDuration(0), "0s");
    assert.equal(formatDuration(45), "45s");
    assert.equal(formatDuration(125), "2m 5s");
    assert.equal(formatDuration(3661), "1h 1m 1s");
  });
});

describe("StatusTracker", () => {
  const t0 = new Date("2026-12-14T10:00:00.000Z");

  it("notifies on offline->online transition and deduplicates repeated online refreshes", () => {
    const tracker = new StatusTracker({ cooldownSeconds: 60, notifyOffline: false, timezone: "UTC" });
    tracker.registerUser(
      { userId: "42", displayName: "Amr <Dev>", username: "amr_dev" },
      false,
      t0
    );

    const msg = tracker.handleStatusChange("42", true, new Date(t0.getTime() + 10_000));
    assert.ok(msg);
    assert.match(msg, /Amr &lt;Dev&gt;/);
    assert.match(msg, /\(@amr_dev\)/);
    assert.match(msg, /online/);

    const dup = tracker.handleStatusChange("42", true, new Date(t0.getTime() + 20_000));
    assert.equal(dup, null);
  });

  it("respects cooldown and calculates online duration when notifyOffline is enabled", () => {
    const tracker = new StatusTracker({ cooldownSeconds: 60, notifyOffline: true, timezone: "UTC" });
    tracker.registerUser({ userId: "42", displayName: "Rimone" }, false, t0);

    const t1 = new Date(t0.getTime() + 10_000);
    assert.ok(tracker.handleStatusChange("42", true, t1));

    const t2 = new Date(t1.getTime() + 15_000);
    const offlineMsg = tracker.handleStatusChange("42", false, t2);
    assert.ok(offlineMsg);
    assert.match(offlineMsg, /15s/);

    // Comes back online after 25s (< 60s cooldown) -> suppressed
    const t3 = new Date(t1.getTime() + 25_000);
    assert.equal(tracker.handleStatusChange("42", true, t3), null);

    // Offline, then online after cooldown expires
    tracker.handleStatusChange("42", false, new Date(t1.getTime() + 65_000));
    assert.ok(tracker.handleStatusChange("42", true, new Date(t1.getTime() + 70_000)));
  });

  it("ignores untracked users and hidden/null statuses", () => {
    const tracker = new StatusTracker();
    tracker.registerUser({ userId: "42", displayName: "Target" }, null, t0);

    assert.equal(tracker.handleStatusChange("999", true, t0), null);
    assert.equal(tracker.handleStatusChange("42", null, t0), null);
  });
});
