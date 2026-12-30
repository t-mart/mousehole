import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createApp, type WebMount } from "../src/backend/app.ts";
import { normalizeBasePath, webBaseFor } from "../src/backend/base-path.ts";
import { buildConfig } from "../src/backend/config.ts";
import { createAppContext } from "../src/backend/context.ts";
import type { FetchLike } from "../src/backend/external-api/fetch.ts";
import { SESSION_COOKIE_NAME } from "../src/backend/session.ts";
import type { State } from "../src/backend/state/serde.ts";
import type { StateStore } from "../src/backend/state/store.ts";

type TestApp = ReturnType<typeof createApp>;

// Tests must never touch the real network; contexts built without an explicit
// fetchImpl fail loudly if anything tries.
const rejectExternalFetch: FetchLike = () =>
  Promise.reject(new Error("unexpected external fetch in test"));

// An in-memory StateStore for tests: no disk, so contexts stay hermetic and
// isolated. The real on-disk StateFileStore is exercised in store.test.ts.
function createInMemoryStateStore(initial?: State): StateStore {
  let state = initial;
  return {
    readIfExists: () => Promise.resolve(state),
    write: (next) => {
      state = next;
      return Promise.resolve();
    },
  };
}

function makeApp(env: NodeJS.ProcessEnv, webMount?: WebMount): TestApp {
  const config = buildConfig({ MOUSEHOLE_AUTH_PASSWORD: "s3cr3t", ...env });
  const ctx = createAppContext(config, {
    fetchImpl: rejectExternalFetch,
    stateFile: createInMemoryStateStore(),
  });
  return createApp(ctx, webMount);
}

function sessionCookie(response: Response): string {
  const header = response.headers
    .getSetCookie()
    .find((candidate) => candidate.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!header) throw new Error("login response missing session cookie");
  return header.split(";")[0] ?? "";
}

async function login(app: TestApp, loginPath: string): Promise<string> {
  const response = await app.request(loginPath, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "s3cr3t" }),
  });
  if (response.status !== 200) {
    throw new Error(`Login failed with ${response.status}`);
  }
  return sessionCookie(response);
}

describe("normalizeBasePath", () => {
  test.each<[string, string]>([
    ["", ""],
    ["/", ""],
    ["//", ""],
    ["mousehole", "/mousehole"],
    ["mousehole/", "/mousehole"],
    ["/mousehole", "/mousehole"],
    ["/mousehole/", "/mousehole"],
    ["/apps/mousehole", "/apps/mousehole"],
    ["  /mousehole/  ", "/mousehole"],
  ])("normalises %j to %j", (value, expected) => {
    expect(normalizeBasePath(value)).toBe(expected);
  });

  test.each([
    // would read as an authority, i.e. an off-site URL
    "//evil.example",
    "/a//b",
    // dot segments
    "/a/../b",
    "/a/./b",
    "/..",
    "/.",
    // whitespace, query, fragment, backslash, control characters
    "/a b",
    "/a\tb",
    "/a?b",
    "/a#b",
    String.raw`/a\b`,
    "/a\u0000b",
    // scheme-ish and characters a mount point never needs
    "https://evil.example",
    "http://evil.example/path",
    "a;b",
  ])("rejects %j", (value) => {
    expect(normalizeBasePath(value)).toBeUndefined();
  });
});

describe("webBaseFor", () => {
  test("is the root base when no prefix is configured", () => {
    expect(webBaseFor("")).toBe("/web/");
  });

  test("nests under the prefix", () => {
    expect(webBaseFor("/mousehole")).toBe("/mousehole/web/");
    expect(webBaseFor("/apps/mousehole")).toBe("/apps/mousehole/web/");
  });
});

describe("MOUSEHOLE_BASE_PATH=/mousehole mounts the whole app", () => {
  const app = makeApp({ MOUSEHOLE_BASE_PATH: "/mousehole" });

  test("serves the health endpoint under the prefix", async () => {
    const response = await app.request("/mousehole/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ lastMamContactResult: "pending" });
  });

  test("serves nothing outside the prefix", async () => {
    for (const outsidePath of ["/health", "/state", "/events"]) {
      const response = await app.request(outsidePath);
      expect(response.status).toBe(404);
    }
  });

  test("redirects the prefix root, trailing slash or not", async () => {
    for (const rootPath of ["/mousehole", "/mousehole/"]) {
      const response = await app.request(rootPath);
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe("/mousehole/web/");
    }
  });

  test("sends a JSON client at the prefix root to the health endpoint", async () => {
    for (const rootPath of ["/mousehole", "/mousehole/"]) {
      const response = await app.request(rootPath, {
        headers: { Accept: "application/json" },
      });
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe("/mousehole/health");
    }
  });

  test("the API is protected and reachable under the prefix", async () => {
    const unauthenticated = await app.request("/mousehole/state");
    expect(unauthenticated.status).toBe(401);

    const cookie = await login(app, "/mousehole/login");
    const authenticated = await app.request("/mousehole/state", {
      headers: { Cookie: cookie },
    });
    expect(authenticated.status).toBe(200);
  });

  test("the SSE stream opens under the prefix", async () => {
    const cookie = await login(app, "/mousehole/login");
    const response = await app.request("/mousehole/events", {
      headers: { Cookie: cookie },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    await response.body?.cancel();
  });

  // The UI has one URL. A document's relative URLs resolve against its own, so
  // serving the slash-less form in place would point the bundle's assets one
  // directory too high.
  test("redirects the slash-less UI mount to the directory form", async () => {
    const response = await app.request("/mousehole/web");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/mousehole/web/");
  });
});

describe("the Vite dev server mount under a prefix", () => {
  const app = makeApp(
    { MOUSEHOLE_BASE_PATH: "/mousehole" },
    { mode: "vite-dev-server-proxy", target: "http://vite.test" },
  );

  // Vite serves the UI from its own `/web/` base, so the mount prefix has to be
  // gone by the time the request reaches it.
  test("forwards the UI request with the mount prefix stripped", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("// bundle"));

    const response = await app.request("/mousehole/web/assets/app.js?v=1");
    expect(response.status).toBe(200);

    const [input] = fetchSpy.mock.calls[0] ?? [];
    expect(input).toBeInstanceOf(Request);
    expect((input as Request).url).toBe(
      "http://vite.test/web/assets/app.js?v=1",
    );
  });

  test("forwards the directory form as the document", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("<html></html>"));

    const response = await app.request("/mousehole/web/");
    expect(response.status).toBe(200);

    const [input] = fetchSpy.mock.calls[0] ?? [];
    expect((input as Request).url).toBe("http://vite.test/web/");
  });

  // The redirect is the app's own, so Vite's origin-root /web/ never becomes a
  // URL this deployment answers.
  test("redirects the slash-less form without asking the dev server", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const response = await app.request("/mousehole/web");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/mousehole/web/");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test("reports an unreachable dev server", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("ECONNREFUSED"));

    const response = await app.request("/mousehole/web/");
    expect(response.status).toBe(502);
    expect(await response.text()).toContain("http://vite.test");
  });
});

describe("the built UI", () => {
  let tmp: string;
  let prefixed: TestApp;
  let atRoot: TestApp;
  const document = "<!doctype html><title>mousehole-document</title>";
  const canary = "served-from-outside-the-dist-root";

  beforeAll(() => {
    tmp = mkdtempSync(path.join(tmpdir(), "mousehole-base-path-"));
    // The served root is a subdirectory, so a traversal attempt has a real file
    // to reach: `canary.json` sits one level above it and must never be served.
    const root = path.join(tmp, "dist");
    mkdirSync(path.join(root, "assets"), { recursive: true });
    writeFileSync(path.join(root, "index.html"), document);
    writeFileSync(path.join(root, "assets", "app.js"), "// bundle");
    writeFileSync(path.join(tmp, "canary.json"), canary);
    prefixed = makeApp(
      { MOUSEHOLE_BASE_PATH: "/mousehole" },
      { mode: "serve-static", root },
    );
    atRoot = makeApp({}, { mode: "serve-static", root });
  });

  afterAll(() => {
    rmSync(tmp, { recursive: true, force: true });
  });

  test("serves the document at the directory form", async () => {
    const response = await prefixed.request("/mousehole/web/");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("mousehole-document");
  });

  test("serves the document at its own file name", async () => {
    const response = await prefixed.request("/mousehole/web/index.html");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("mousehole-document");
  });

  test("sends the slash-less UI mount to the directory form", async () => {
    const response = await prefixed.request("/mousehole/web");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/mousehole/web/");
  });

  test("sends the prefix root to the UI", async () => {
    const response = await prefixed.request("/mousehole/");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/mousehole/web/");
  });

  test("serves assets with the prefix stripped before the /web segment", async () => {
    const response = await prefixed.request("/mousehole/web/assets/app.js");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("bundle");
  });

  // Every UI route carries the prefix, so a registration that missed it would
  // serve the app's document from the origin root.
  test("serves nothing at the origin root when mounted under a prefix", async () => {
    for (const outsidePath of ["/web", "/web/", "/web/index.html"]) {
      const response = await prefixed.request(outsidePath);
      expect(response.status).toBe(404);
    }
  });

  test("does not serve a file at the same path outside the prefix", async () => {
    const response = await prefixed.request("/web/assets/app.js");
    expect(response.status).toBe(404);
  });

  // The mount strips the prefix from the already-decoded path before serveStatic
  // resolves it, so what reaches `join(root, …)` decides whether it can read
  // outside the root. `%2f` survives `decodeURI` (reserved characters stay
  // encoded) and a literal `../` is normalised away by the URL parser before it
  // gets here, so what these rows pin is the outcome — nothing outside the root
  // is served — and the canary is the file that would leak if an encoded
  // separator ever became a real one.
  test.each([
    "/mousehole/web/..%2fcanary.json",
    "/mousehole/web/assets/..%2f..%2fcanary.json",
  ])(
    "does not serve a file outside the dist root through %s",
    async (requestPath) => {
      const response = await prefixed.request(requestPath);
      expect(response.status).toBe(404);
      expect(await response.text()).not.toContain(canary);
    },
  );

  // With no prefix configured the app is unchanged in shape, except that the
  // slash-less UI mount now redirects: the build's asset URLs are relative, so
  // the document has to be loaded from its directory.
  test("at the origin root, redirects /web and serves /web/", async () => {
    const slashless = await atRoot.request("/web");
    expect(slashless.status).toBe(302);
    expect(slashless.headers.get("location")).toBe("/web/");

    const document = await atRoot.request("/web/");
    expect(document.status).toBe(200);
    expect(await document.text()).toContain("mousehole-document");

    const asset = await atRoot.request("/web/assets/app.js");
    expect(asset.status).toBe(200);
  });

  test("at the origin root, sends / to the UI", async () => {
    const response = await atRoot.request("/");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/web/");
  });
});
