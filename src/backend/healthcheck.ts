import { resolveProxySecret } from "./config.ts";
import { PROXY_SECRET_HEADER } from "./http-boundary.ts";

export function makeHealthcheckRequest(
  env: NodeJS.ProcessEnv,
  readTextFileSync?: (filePath: string) => string,
): Request {
  const secret = resolveProxySecret(env, readTextFileSync);
  const port = env.MOUSEHOLE_PORT?.trim() || "5010";
  return new Request(`http://localhost:${port}/health`, {
    headers: secret ? { [PROXY_SECRET_HEADER]: secret } : undefined,
  });
}

if (import.meta.main) {
  const response = await fetch(makeHealthcheckRequest(process.env));
  if (!response.ok)
    throw new Error(`Healthcheck failed: HTTP ${response.status}`);
}
