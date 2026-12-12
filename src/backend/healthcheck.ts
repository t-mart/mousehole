import { normalizeBasePath } from "./base-path.ts";
import { resolveProxySecret } from "./config.ts";
import { PROXY_SECRET_HEADER } from "./http-boundary.ts";

export function makeHealthcheckRequest(
  env: NodeJS.ProcessEnv,
  readTextFileSync?: (filePath: string) => string,
): Request {
  const secret = resolveProxySecret(env, readTextFileSync);
  const port = env.MOUSEHOLE_PORT?.trim() || "5010";
  // The probe has to follow the mount, or a prefixed container is reported
  // unhealthy for serving where it was told to. An unusable value stops the
  // server at startup, so there is nothing for the probe to reach anyway.
  const basePath = normalizeBasePath(env.MOUSEHOLE_BASE_PATH ?? "") ?? "";
  return new Request(`http://localhost:${port}${basePath}/health`, {
    headers: secret ? { [PROXY_SECRET_HEADER]: secret } : undefined,
  });
}

if (import.meta.main) {
  const response = await fetch(makeHealthcheckRequest(process.env));
  if (!response.ok)
    throw new Error(`Healthcheck failed: HTTP ${response.status}`);
}
