import { Temporal } from "temporal-polyfill";

import { createContactScheduler } from "../src/backend/contact.ts";
import type { FetchLike } from "../src/backend/external-api/fetch.ts";
import type { State } from "../src/backend/state/serde.ts";
import type { StateStore } from "../src/backend/state/store.ts";
import { createMamTestServer } from "./lib/mam-test-server.ts";

describe("contact scheduler", () => {
  test("contacts MAM at the interval and stops future contacts", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const mam = createMamTestServer();
      let state: State | undefined = { cookie: "saved-cookie" };
      const store: StateStore = {
        readIfExists: () => Promise.resolve(state),
        write: (next) => {
          state = next;
          return Promise.resolve();
        },
      };
      const contacts = createContactScheduler({
        intervalSeconds: 60,
        mamRequestTimeoutSeconds: 10,
        stateFile: store,
        notifyClients: vi.fn(),
        fetchImpl: mam.fetchImpl,
      });

      contacts.start();
      await vi.advanceTimersByTimeAsync(0);
      expect(mam.received).toHaveLength(1);

      await vi.advanceTimersByTimeAsync(59_999);
      expect(mam.received).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(mam.received).toHaveLength(2);

      await contacts.stop();
      await vi.advanceTimersByTimeAsync(120_000);
      expect(mam.received).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  test("a failed write preserves the cookie and sends no notification", async () => {
    const previous: State = { cookie: "saved-cookie" };
    const store: StateStore = {
      readIfExists: () => Promise.resolve(previous),
      write: vi.fn().mockRejectedValue(new Error("disk full")),
    };
    const notifyClients = vi.fn();
    const mam = createMamTestServer();
    const contacts = createContactScheduler({
      intervalSeconds: 60,
      mamRequestTimeoutSeconds: 10,
      stateFile: store,
      notifyClients,
      fetchImpl: mam.fetchImpl,
    });

    await expect(contacts.commitContact("new-cookie")).rejects.toThrow(
      "disk full",
    );
    expect(mam.received.at(-1)?.mamId).toBe("new-cookie");
    expect(previous.cookie).toBe("saved-cookie");
    expect(notifyClients).not.toHaveBeenCalled();
    await contacts.stop();
  });

  test("preserves an old baseline through failure and records a throttled change", async () => {
    const oldContact: State["lastMamContact"] = {
      at: Temporal.ZonedDateTime.from("2025-01-01T00:00:00+00:00[UTC]"),
      reached: true,
      ip: "192.0.2.1",
      asn: 64_495,
      as: "OLD-AS",
    };
    let state: State = { cookie: "saved-cookie", lastMamContact: oldContact };
    let fetch: FetchLike = vi.fn().mockRejectedValue(new Error("offline"));
    const store: StateStore = {
      readIfExists: () => Promise.resolve(state),
      write: (next) => {
        state = next;
        return Promise.resolve();
      },
    };
    const contacts = createContactScheduler({
      intervalSeconds: 60,
      mamRequestTimeoutSeconds: 10,
      stateFile: store,
      notifyClients: vi.fn(),
      fetchImpl: (input, init) => fetch(input, init),
    });

    try {
      const failed = await contacts.commitContact();
      expect(failed.lastMamContact?.reached).toBe(false);
      expect(failed.history).toEqual([
        {
          at: oldContact.at,
          ip: "192.0.2.1",
          asn: 64_495,
          as: "OLD-AS",
        },
      ]);

      fetch = createMamTestServer({
        ip: "203.0.113.7",
        asn: 64_496,
        outcome: "lastChangeTooRecent",
      }).fetchImpl;
      const changed = await contacts.commitContact();
      expect(changed.lastMamContact?.reached).toBe(true);
      if (changed.lastMamContact?.reached) {
        expect(changed.lastMamContact.ipUpdate?.httpStatus).toBe(429);
      }
      expect(changed.history?.map(({ ip, asn }) => ({ ip, asn }))).toEqual([
        { ip: "192.0.2.1", asn: 64_495 },
        { ip: "203.0.113.7", asn: 64_496 },
      ]);
      expect(changed.history?.[1]?.at.epochMilliseconds).toBeGreaterThan(
        oldContact.at.epochMilliseconds,
      );

      const unchanged = await contacts.commitContact("new-cookie");
      expect(unchanged.cookie).toBe("new-cookie");
      expect(unchanged.history).toEqual(changed.history);
    } finally {
      await contacts.stop();
    }
  });

  test("keeps five distinct observations across cookie setup and later contacts", async () => {
    let state: State | undefined;
    let fetch: FetchLike = createMamTestServer({ ip: "203.0.113.1" }).fetchImpl;
    const store: StateStore = {
      readIfExists: () => Promise.resolve(state),
      write: (next) => {
        state = next;
        return Promise.resolve();
      },
    };
    const contacts = createContactScheduler({
      intervalSeconds: 60,
      mamRequestTimeoutSeconds: 10,
      stateFile: store,
      notifyClients: vi.fn(),
      fetchImpl: (input, init) => fetch(input, init),
    });

    try {
      const baseline = await contacts.commitContact();
      expect(baseline.history?.map((entry) => entry.ip)).toEqual([
        "203.0.113.1",
      ]);
      const sameIdentity = await contacts.commitContact("cookie");
      expect(sameIdentity.history).toEqual(baseline.history);

      fetch = createMamTestServer({ ip: "203.0.113.1", asn: 64_500 }).fetchImpl;
      const asnChange = await contacts.commitContact();
      expect(asnChange.history?.map((entry) => entry.asn)).toEqual([
        64_496, 64_500,
      ]);

      for (let index = 2; index <= 7; index++) {
        fetch = createMamTestServer({ ip: `203.0.113.${index}` }).fetchImpl;
        await contacts.commitContact();
      }
      expect(state?.history?.map((entry) => entry.ip)).toEqual([
        "203.0.113.3",
        "203.0.113.4",
        "203.0.113.5",
        "203.0.113.6",
        "203.0.113.7",
      ]);
    } finally {
      await contacts.stop();
    }
  });
});
