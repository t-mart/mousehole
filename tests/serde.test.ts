import { Temporal } from "temporal-polyfill";

import {
  deserializeState,
  serializeState,
  toPublicState,
  type MamContact,
  type State,
} from "../src/backend/state/serde.ts";

const at = Temporal.ZonedDateTime.from("2025-06-21T13:26:50.536+00:00[UTC]");

const contact: MamContact = {
  at,
  reached: true,
  ip: "1.2.3.4",
  asn: 12_345,
  as: "TestAS",
  ipUpdate: { success: true, msg: "some message", httpStatus: 200 },
};

const state: State = {
  cookie: "secret-cookie",
  lastMamContact: contact,
  history: [
    {
      at: Temporal.ZonedDateTime.from("2025-06-20T10:00:00+00:00[UTC]"),
      ip: "9.9.9.9",
      asn: 999,
      as: "OldAS",
    },
    { at, ip: contact.ip, asn: contact.asn, as: contact.as },
  ],
};

describe("serialize / deserialize", () => {
  test("round-trips losslessly", () => {
    const serialized = serializeState(state);
    expect(serializeState(deserializeState(serialized))).toEqual(serialized);
  });

  test("stamps the current version and keeps the cookie on disk", () => {
    const serialized = serializeState(state);
    expect(serialized.version).toBe(2);
    expect(serialized.cookie).toBe("secret-cookie");
  });

  test("round-trips history and reads states without it", () => {
    const serialized = serializeState(state);
    expect(serialized.history?.map((entry) => entry.ip)).toEqual([
      "9.9.9.9",
      "1.2.3.4",
    ]);
    expect(deserializeState(serialized).history).toEqual(state.history);

    delete serialized.history;
    expect(deserializeState(serialized).history).toBeUndefined();
  });

  test.each([
    "2026-11-04T12:09:17.461+01:00[UTC]",
    "2026-11-04T12:09:17.461-08:00[America/Vancouver]",
    "2026-11-04T12:09:17.461-07:00[America/Vancouver]",
  ])(
    "restores the recorded instant despite timezone rule differences: %s",
    (timestamp) => {
      const serialized = serializeState(state);
      serialized.lastMamContact = { ...contact, at: timestamp };

      const restored = deserializeState(serialized);

      expect(restored.cookie).toBe(state.cookie);
      expect(restored.lastMamContact?.at.epochMilliseconds).toBe(
        Temporal.Instant.from(timestamp).epochMilliseconds,
      );
      expect(restored.lastMamContact?.reached).toBe(true);
      expect(
        deserializeState(serializeState(restored)).lastMamContact?.at
          .epochMilliseconds,
      ).toBe(restored.lastMamContact?.at.epochMilliseconds);
    },
  );
});

describe("toPublicState", () => {
  test("omits the cookie, exposing only its presence", () => {
    const pub = toPublicState(state, "2025-06-21T14:00:00+00:00[UTC]");

    expect(pub.hasCookie).toBe(true);
    expect("cookie" in pub).toBe(false);
    expect(JSON.stringify(pub)).not.toContain("secret-cookie");
    expect("hasAuth" in pub).toBe(false);
    expect(pub.lastMamContact).toBeDefined();
    expect(pub.history?.map((entry) => entry.ip)).toEqual([
      "9.9.9.9",
      "1.2.3.4",
    ]);
  });

  test("reports no cookie and no contact without state", () => {
    const pub = toPublicState();
    expect(pub.hasCookie).toBe(false);
    expect(pub.lastMamContact).toBeUndefined();
  });
});
