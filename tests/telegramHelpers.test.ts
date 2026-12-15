import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Api } from "teleproto";
import {
  buildUserDisplayName,
  extractUserStatus,
  resolveEntityIdentifier,
} from "../src/telegramHelpers";

describe("telegramHelpers", () => {
  it("resolves numeric IDs safely and preserves usernames/phones", () => {
    assert.equal(resolveEntityIdentifier("123456789"), 123456789);
    assert.equal(resolveEntityIdentifier("@amr_dev"), "@amr_dev");
    assert.equal(resolveEntityIdentifier("+201001112222"), "+201001112222");
    // Above MAX_SAFE_INTEGER stays string
    assert.equal(resolveEntityIdentifier("99999999999999999999"), "99999999999999999999");
  });

  it("builds user display names with username and ID fallbacks", () => {
    const full = new Api.User({ id: 1 as never, firstName: "Amr", lastName: "Bedir" });
    assert.equal(buildUserDisplayName(full), "Amr Bedir");

    const handleOnly = new Api.User({ id: 2 as never, username: "rimone" });
    assert.equal(buildUserDisplayName(handleOnly), "@rimone");

    const idOnly = new Api.User({ id: 3 as never });
    assert.equal(buildUserDisplayName(idOnly), "3");
  });

  it("extracts online, offline, and hidden user statuses", () => {
    const online = new Api.User({
      id: 1 as never,
      status: new Api.UserStatusOnline({ expires: 1_700_000_000 }),
    });
    assert.deepEqual(extractUserStatus(online), { initialOnline: true, statusLabel: "online" });

    const offline = new Api.User({
      id: 2 as never,
      status: new Api.UserStatusOffline({ wasOnline: 1_700_000_000 }),
    });
    assert.deepEqual(extractUserStatus(offline), { initialOnline: false, statusLabel: "offline" });

    const hidden = new Api.User({
      id: 3 as never,
      status: new Api.UserStatusRecently({}),
    });
    assert.deepEqual(extractUserStatus(hidden), {
      initialOnline: null,
      statusLabel: "hidden (UserStatusRecently)",
    });
  });
});
