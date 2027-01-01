import type { AppContext } from "#backend/context.ts";
import { classify, type ContactStatus } from "#shared/public-state.ts";

export type GetHealthResponseBody = {
  lastMamContactResult: ContactStatus;
};

// A pure read of the last contact. No network call.
export async function handleGetHealth(
  ctx: AppContext,
): Promise<GetHealthResponseBody> {
  const state = await ctx.stateFile.readIfExists();
  const reason = classify(state?.lastMamContact);
  return { lastMamContactResult: reason };
}

export function httpStatusForLastContact(result: ContactStatus): 200 | 503 {
  return result === "ok" ? 200 : 503;
}
