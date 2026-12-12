import { Hono, type Context } from "hono";
import { accepts } from "hono/accepts";
import { bodyLimit } from "hono/body-limit";
import { serveStatic } from "hono/bun";
import { proxy } from "hono/proxy";

import { webBaseFor } from "#backend/base-path.ts";
import type { AppContext } from "#backend/context.ts";
import { toErrorResponseArgs } from "#backend/error.ts";
import { handlePutCookie } from "#backend/handlers/cookie.ts";
import { handleGetHealth } from "#backend/handlers/health.ts";
import { handlePostLogin } from "#backend/handlers/login.ts";
import { handleGetMetrics } from "#backend/handlers/metrics.ts";
import { handleGetState } from "#backend/handlers/state.ts";
import { handlePostUpdate } from "#backend/handlers/updates.ts";
import {
  hostAllowed,
  originAllowed,
  requireAuth,
  requireProxySecret,
  requireJsonBody,
  PROXY_SECRET_HEADER,
} from "#backend/http-boundary.ts";
import { logger } from "#backend/logger.ts";
import { extractSessionId } from "#backend/session.ts";
import type { PublicConfig } from "#shared/public-config.ts";

const healthEndpointPath = "/health";

const maxJsonRequestBodyBytes = 8 * 1024;

/**
 * How the web UI is served under /web. Dev reverse-proxies to the Vite dev
 * server (single origin: no CORS, no cookie config, dev URL == prod URL);
 * prod serves the `vite build` output. Tests omit it to mount nothing.
 */
export type WebMount =
  | { mode: "vite-dev-server-proxy"; target: string }
  | { mode: "serve-static"; root: string };

/**
 * Pure assembly of the HTTP app: routes + middleware over a Hono instance.
 * Binding a listener, background tasks, and signal handling live in server.ts.
 *
 * @param ctx - the app's config and stateful services (see context.ts).
 * @param webMount - how to serve the frontend under /web, if at all.
 */
export function createApp(ctx: AppContext, webMount?: WebMount): Hono {
  const host = hostAllowed(ctx.config.allowedHosts);
  const auth = requireAuth(
    ctx.config.auth,
    ctx.sessions.isSessionValid,
    ctx.config.proxySecret !== undefined,
  );
  const origin = originAllowed(ctx.config.allowedOrigins);

  // Every route is mounted under the configured prefix, "" being the origin
  // root: Hono applies it to each registration on this instance, so no route
  // template below names the mount.
  const configuredBasePath = ctx.config.basePath;
  const app = new Hono().basePath(configuredBasePath);

  app.use(requireProxySecret(ctx.config.proxySecret));

  app.use(async (c, next) => {
    await next();
    logger.debug(`${c.req.method} ${c.req.path} → ${c.res.status}`);
  });

  app.use(
    bodyLimit({
      maxSize: maxJsonRequestBodyBytes,
      onError: (c) =>
        c.json(
          {
            type: "payload-too-large",
            message: `Request body must not exceed ${maxJsonRequestBodyBytes} bytes.`,
          },
          413,
        ),
    }),
  );

  app.onError((error, c) => {
    const { body, status } = toErrorResponseArgs(error);
    return c.json(body, status);
  });

  app.notFound((c) => c.json({ type: "not-found", message: "Not Found" }, 404));

  // `/` sends a browser to the UI and anything else to the health endpoint.
  // Both targets carry this deployment's prefix, and the UI's carries the
  // trailing slash its relative asset and API URLs resolve against.
  const rootHandler = (c: Context) => {
    const mediaType = accepts(c, {
      header: "Accept",
      supports: ["text/html", "application/json"],
      default: "text/html",
    });
    return c.redirect(
      mediaType === "text/html"
        ? webBaseFor(configuredBasePath)
        : `${configuredBasePath}${healthEndpointPath}`,
    );
  };
  app.get("/", rootHandler);
  // The `/` route registers as `<prefix>` behind a mount; the empty path
  // registers as `<prefix>/`, so the mount root answers with or without its
  // trailing slash. At the origin root the empty path registers as `/` again,
  // where the registration above already answers.
  app.get("", rootHandler);

  app.post("/login", host, origin, requireJsonBody, async (c) => {
    const result = await handlePostLogin(
      c.req.raw,
      ctx.config.auth,
      ctx.sessions,
    );
    if (!result.ok) {
      return c.json({ ok: false, message: result.message }, result.status);
    }
    ctx.sessions.applyCookie(c, result.sessionId);
    return c.json({ ok: true });
  });

  app.post("/logout", host, origin, (c) => {
    ctx.sessions.deleteRequestSession(c.req.raw);
    ctx.sessions.clearCookie(c);
    return c.json({ ok: true });
  });

  app.post("/updates", host, auth, origin, async (c) =>
    c.json(await handlePostUpdate(ctx)),
  );

  app.get("/config", host, (c) => {
    const config: PublicConfig = {
      authEnabled: ctx.config.auth.type === "configured",
    };
    c.header("Cache-Control", "no-store");
    return c.json(config);
  });

  app.get("/state", host, auth, async (c) => c.json(await handleGetState(ctx)));

  app.put("/cookie", host, auth, origin, requireJsonBody, async (c) =>
    c.json(await handlePutCookie(ctx, c.req.raw)),
  );

  app.get(healthEndpointPath, async (c) => c.json(await handleGetHealth(ctx)));

  app.get("/metrics", async (c) =>
    c.body(await handleGetMetrics(ctx), 200, {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
      "Cache-Control": "no-store",
    }),
  );

  app.get("/events", host, auth, origin, (c) => {
    const sessionId = extractSessionId(c.req.raw) ?? "";
    let unregister: (() => void) | undefined;
    const stream = new ReadableStream<string>({
      start(controller) {
        unregister = ctx.sse.register({ sessionId, controller });
      },
      cancel() {
        unregister?.();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  });

  // The web UI. Not protected: the login page itself needs these assets.
  //
  // The UI is served from `<prefix>/web/` only. A document's relative URLs
  // resolve against its own, so the slash-less form is a redirect rather than a
  // second copy: served in place it would resolve the bundle's assets one
  // directory too high.
  app.get("/web", (c) => c.redirect(webBaseFor(configuredBasePath)));

  if (webMount?.mode === "vite-dev-server-proxy") {
    const proxyToVite = async (c: Context) => {
      const { pathname, search } = new URL(c.req.url);
      // Vite serves the UI from its own /web/ base, so the mount prefix has to
      // be gone by the time the request reaches it.
      const path = pathname.slice(configuredBasePath.length);
      try {
        const headers = new Headers(c.req.raw.headers);
        headers.delete(PROXY_SECRET_HEADER);
        return await proxy(`${webMount.target}${path}${search}`, {
          headers,
        });
      } catch {
        return c.text(
          `The Vite dev server isn't reachable at ${webMount.target}.\n` +
            "Start it with `bun dev:web`, or run both processes with `bun dev`.",
          502,
        );
      }
    };
    // The redirect above answers /web; the wildcard answers /web/ and below.
    app.get("/web/*", proxyToVite);
  } else if (webMount?.mode === "serve-static") {
    app.use(
      "/web/*",
      serveStatic({
        root: webMount.root,
        rewriteRequestPath: (requestPath) => {
          // Strip the mount first, then the UI's own segment, in that order.
          // serveStatic rejects "."/".." segments, "//", and backslashes in
          // the decoded path before this runs, and a validated prefix carries
          // none of them, so the remainder cannot climb out of `root`.
          const withoutBase = configuredBasePath
            ? requestPath.slice(configuredBasePath.length)
            : requestPath;
          return withoutBase.replace(/^\/web/, "");
        },
      }),
    );
    // serveStatic falls through when it finds no file, which leaves the request
    // to the app's 404.
  }

  return app;
}
