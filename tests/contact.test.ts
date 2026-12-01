import { createContactScheduler } from "../src/backend/contact.ts";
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
});
