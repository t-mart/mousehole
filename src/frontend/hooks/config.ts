import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import type { PublicConfig } from "#shared/public-config.ts";

const queryKey = ["config"] as const;

async function getConfig(): Promise<PublicConfig> {
  let response: Response;
  try {
    response = await fetch("/config");
  } catch {
    throw new Error(
      "Cannot reach the server. Check that the backend runs, then retry.",
    );
  }
  if (!response.ok) {
    throw new Error(`GET /config failed with status ${response.status}`);
  }
  const config: unknown = await response.json().catch(() => undefined);
  if (
    typeof config !== "object" ||
    config === null ||
    !("authEnabled" in config) ||
    typeof config.authEnabled !== "boolean"
  ) {
    throw new Error("GET /config returned an unreadable body");
  }
  return config as PublicConfig;
}

export function useConfigQuery() {
  return useQuery({
    queryKey,
    queryFn: getConfig,
    staleTime: Infinity,
    retry: false,
  });
}

export function useConfigActions() {
  const queryClient = useQueryClient();
  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey }),
    [queryClient],
  );
  return { invalidate };
}
