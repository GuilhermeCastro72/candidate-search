import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { apiFetch } from "../../api/client";
import { useGuestLogin } from "../../api/hooks";

export type TryDemoState = "idle" | "waking" | "signing-in";

// The free API host sleeps when idle. Pinging it on arrival starts the wake-up before the
// visitor clicks; any answer, even an error, means the server is up enough to try.
const healthQuery = {
  queryKey: ["health"],
  queryFn: () => apiFetch("/api/health").then(() => true, () => true),
  staleTime: Infinity,
} as const;

/** Wakes the server on mount; `start` waits for it, signs in as a guest and opens the demo. */
export const useTryDemo = () => {
  useQuery(healthQuery);
  const queryClient = useQueryClient();
  const guestLogin = useGuestLogin();
  const navigate = useNavigate();
  const [waking, setWaking] = useState(false);

  const start = async () => {
    if (queryClient.getQueryData(healthQuery.queryKey) === undefined) {
      setWaking(true);
      await queryClient.fetchQuery(healthQuery);
      setWaking(false);
    }
    guestLogin.mutate(undefined, { onSuccess: () => navigate("/roles") });
  };

  const state: TryDemoState = waking ? "waking" : guestLogin.isPending ? "signing-in" : "idle";
  return { state, start, error: guestLogin.error };
};
