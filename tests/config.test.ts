import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatTimestampInTimezone, loadConfig, parseBool, parseTargetUsers, validateTimezone } from "../src/config";

describe("config parsing", () => {
  it("parses and deduplicates TARGET_USERS", () => {
    assert.deepEqual(
      parseTargetUsers(" @alice , 123456789, +201001112222 , @alice "),
      ["@alice", "123456789", "+201001112222"]
    );
    assert.deepEqual(parseTargetUsers("   "), []);
  });

  it("parses boolean strings and rejects invalid values", () => {
    assert.equal(parseBool("true", false), true);
    assert.equal(parseBool("1", false), true);
    assert.equal(parseBool("no", true), false);
    assert.equal(parseBool(undefined, true), true);
    assert.throws(() => parseBool("maybe", false), /Invalid boolean/);
  });

  it("validates IANA and UTC offset timezones", () => {
    assert.equal(validateTimezone("UTC"), "UTC");
    assert.equal(validateTimezone("Africa/Cairo"), "Africa/Cairo");
    assert.equal(validateTimezone("UTC+2"), "UTC+2");
    assert.throws(() => validateTimezone("Mars/Olympus"), /Invalid TIMEZONE/);
  });

  it("formats timestamps for UTC and fixed offsets", () => {
    const sample = new Date("2026-12-14T10:00:00.000Z");
    assert.equal(formatTimestampInTimezone(sample, "UTC"), "2026-12-14 10:00:00 UTC");
    assert.equal(formatTimestampInTimezone(sample, "UTC+2"), "2026-12-14 12:00:00 UTC+02:00");
  });

  it("loads valid env config and rejects mismatched bot fields", () => {
    const prev = { ...process.env };
    try {
      process.env = {
        TG_API_ID: "123456",
        TG_API_HASH: "hash_abc",
        TG_SESSION_STRING: "session_xyz",
        TARGET_USERS: "@demo,987654",
        BOT_TOKEN: "111:AAA",
        NOTIFY_CHAT_ID: "999",
        NOTIFY_OFFLINE: "true",
        COOLDOWN_SECONDS: "45",
      };

      const cfg = loadConfig();
      assert.equal(cfg.apiId, 123456);
      assert.deepEqual(cfg.targetUsers, ["@demo", "987654"]);
      assert.equal(cfg.notifyOffline, true);
      assert.equal(cfg.cooldownSeconds, 45);
      assert.equal(cfg.botToken, "111:AAA");

      delete process.env.NOTIFY_CHAT_ID;
      assert.throws(() => loadConfig(), /BOT_TOKEN and NOTIFY_CHAT_ID/);
    } finally {
      process.env = prev;
    }
  });
});
