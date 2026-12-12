import { COPY } from "@cs/shared";
import { FormError } from "../../components/FormError";
import { PenLink } from "../../components/PenLink";
import { PenButton } from "../../components/PenButton";
import type { TryDemoState } from "./useTryDemo";
import { useTryDemo } from "./useTryDemo";

const buttonLabel: Record<TryDemoState, string> = {
  idle: "Try the demo",
  waking: COPY.waking,
  "signing-in": "Opening the demo…",
};

/** The one action on the landing page: sign in as a guest, waiting for a sleeping server if needed. */
export const TryDemo = () => {
  const { state, start, error } = useTryDemo();
  return (
    <div className="flex flex-col items-start gap-3">
      <PenButton type="button" busy={state !== "idle"} onClick={() => void start()} className="min-w-[15.5rem]">
        {buttonLabel[state]}
      </PenButton>
      {error && <FormError message={error.message} />}
      <p className="text-[0.9375rem] text-ink-soft">
        No sign-up needed. Or{" "}
        <PenLink to="/login">
          Log in
        </PenLink>{" "}
        ·{" "}
        <PenLink to="/signup">
          Sign up
        </PenLink>
      </p>
      <div role="status" className="text-sm leading-snug text-ink-soft empty:-mt-3">
        {state === "waking" && (
          <p className="max-w-[36ch]">The free server sleeps when nobody is using it. Waking it can take up to a minute.</p>
        )}
      </div>
    </div>
  );
};
