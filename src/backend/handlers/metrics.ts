import type { AppContext } from "#backend/context.ts";
import {
  classify,
  CONTACT_STATUSES,
  type ContactStatus,
} from "#shared/public-state.ts";

export function formatLastMamContactMetrics(
  status: ContactStatus,
  timestampSeconds?: number,
): string {
  const name = "mousehole_last_mam_contact";
  const timestampName = `${name}_timestamp_seconds`;
  return [
    `# HELP ${name} Result of the most recent MAM contact (1 if selected, else 0).`,
    `# TYPE ${name} gauge`,
    ...CONTACT_STATUSES.map(
      (result) => `${name}{result="${result}"} ${Number(result === status)}`,
    ),
    `# HELP ${timestampName} Unix time of the most recent MAM contact.`,
    `# TYPE ${timestampName} gauge`,
    ...(timestampSeconds === undefined
      ? []
      : [`${timestampName} ${timestampSeconds}`]),
    "",
  ].join("\n");
}

export async function handleGetMetrics(ctx: AppContext): Promise<string> {
  const state = await ctx.stateFile.readIfExists();
  const contact = state?.lastMamContact;
  return formatLastMamContactMetrics(
    classify(contact),
    contact && contact.at.epochMilliseconds / 1000,
  );
}
