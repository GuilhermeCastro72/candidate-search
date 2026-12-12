import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useGuestLogin } from "../../api/hooks";
import { pingHealth } from "./pingHealth";

export type TryDemoState = "idle" | "waking" | "signing-in";

// The free API host sleeps when idle. Pinging it on arrival starts the wake-up before the
// visitor clicks.
const healthQuery = {
  queryKey: ["health"],
  queryFn: () => pingHealth(),
  staleTime: Infinity,
} as const;

/**
 * Wakes the server on mount; `start` waits for it, signs in as a guest and opens the demo.
 * From the click until the demo opens (or the guest login fails) the state is never "idle",
 * so the button stays disabled throughout, and a second click in the same tick is ignored.
 */
export const useTryDemo = () => {
  const health = useQuery(healthQuery);
  const queryClient = useQueryClient();
  const guestLogin = useGuestLogin();
  const navigate = useNavigate();
  const [started, setStarted] = useState(false);
  const inFlight = useRef(false);
  // Leaving the page while the server wakes cancels the demo: no guest account is created.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const start = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setStarted(true);
    await queryClient.fetchQuery(healthQuery);
    if (!mounted.current) return;
    guestLogin.mutate(undefined, {
      // On success the page is left as it is until /roles replaces it.
      onSuccess: () => navigate("/roles"),
      onError: () => {
        inFlight.current = false;
        setStarted(false);
      },
    });
  };

  const state: TryDemoState = !started ? "idle" : health.isSuccess ? "signing-in" : "waking";
  return { state, start, error: guestLogin.error };
};
