import type { ContentfulStatusCode } from "hono/utils/http-status";

import type { AppContext } from "#backend/context.ts";
import { classify, type ContactStatus } from "#shared/public-state.ts";

export type GetHealthResponseBody = {
  lastMamContactResult: ContactStatus;
};

// A pure read of the last contact. No network call. This function
// returns (and thus responds with a 200) while the server is
// up and able to read its persisted state.
export async function handleGetHealth(
  ctx: AppContext,
): Promise<GetHealthResponseBody> {
  const state = await ctx.stateFile.readIfExists();
  const reason = classify(state?.lastMamContact);
  return { lastMamContactResult: reason };
}

// HTTP status for GET /health/contact. Monitors that treat 400 and above as
// down read this and ignore the body. `throttled` stays 2xx: MAM accepted the
// cookie and deferred the IP update. `rejected` is 422 so it stays distinct
// from the proxy-secret 403.
const contactProbeStatus = {
  ok: 200,
  throttled: 202,
  pending: 503,
  unreachable: 502,
  "no-cookie": 424,
  rejected: 422,
} as const satisfies Record<ContactStatus, ContentfulStatusCode>;

export function httpStatusForContact(
  result: ContactStatus,
): ContentfulStatusCode {
  return contactProbeStatus[result];
}
