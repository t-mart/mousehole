import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";

import { buildConfig } from "../src/backend/config.ts";
import { createAppContext } from "../src/backend/context.ts";
import { logger } from "../src/backend/logger.ts";
import type { State } from "../src/backend/state/serde.ts";
import { StateFileStore } from "../src/backend/state/store.ts";
import { createMamTestServer } from "./lib/mam-test-server.ts";

let directory: string;

beforeEach(() => {
  directory = mkdtempSync(path.join(import.meta.dirname, ".tmp-seed-cookie-"));
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

async function startWithSeed(initialState?: State) {
  const store = new StateFileStore(directory);
  if (initialState) await store.write(initialState);

  const mam = createMamTestServer();
  const logInfo = vi.spyOn(logger, "info").mockImplementation(() => {});
  const config = buildConfig({
    MOUSEHOLE_SEED_COOKIE: "seed-cookie",
    MOUSEHOLE_STATE_DIR_PATH: directory,
    MOUSEHOLE_UPDATE_INTERVAL_SECONDS: "3600",
  });
  const ctx = createAppContext(config, { fetchImpl: mam.fetchImpl });
  ctx.contacts.start();
  await ctx.contacts.stop();

  return { store, mam, logInfo };
}

describe("startup seed cookie", () => {
  test("uses and persists the seed when no state file exists", async () => {
    const { store, mam, logInfo } = await startWithSeed();

    expect(mam.received).toEqual([
      expect.objectContaining({
        path: "/json/dynamicSeedbox.php",
        mamId: "seed-cookie",
      }),
    ]);
    const state = await store.readIfExists();
    expect(state?.cookie).toBe("seed-cookie");
    expect(logInfo).toHaveBeenCalledWith(
      "MOUSEHOLE_SEED_COOKIE used because no state file exists.",
    );
  });

  test.each([
    {
      name: "a stored cookie",
      initialState: { cookie: "stored-cookie" },
      path: "/json/dynamicSeedbox.php",
      cookie: "stored-cookie",
    },
    {
      name: "a state file without a cookie",
      initialState: {},
      path: "/json/jsonIp.php",
      cookie: undefined,
    },
  ])(
    "ignores the seed when $name exists",
    async ({ initialState, path, cookie }) => {
      const { store, mam, logInfo } = await startWithSeed(initialState);

      expect(mam.received).toEqual([
        expect.objectContaining({ path, mamId: cookie }),
      ]);
      const state = await store.readIfExists();
      expect(state?.cookie).toBe(cookie);
      expect(logInfo).toHaveBeenCalledWith(
        "MOUSEHOLE_SEED_COOKIE ignored because a state file exists.",
      );
    },
  );
});
