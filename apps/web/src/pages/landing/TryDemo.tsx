import { COPY } from "@cs/shared";
import { Link } from "react-router";
import { FormError } from "../../components/FormError";
import { PenButton } from "../../components/PenButton";
import type { TryDemoState } from "./useTryDemo";
import { useTryDemo } from "./useTryDemo";

const buttonLabel: Record<TryDemoState, string> = {
  idle: "Try the demo",
  waking: COPY.waking,
  "signing-in": "Opening the demo…",
};

const linkClass = "font-semibold text-pen underline hover:text-pen-deep hover:decoration-2";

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
        <Link to="/login" className={linkClass}>
          Log in
        </Link>{" "}
        ·{" "}
        <Link to="/signup" className={linkClass}>
          Sign up
        </Link>
      </p>
      <p role="status" className="min-h-10 max-w-[36ch] text-sm leading-snug text-ink-soft">
        {state === "waking" && "The free server sleeps when nobody is using it. Waking it can take up to a minute."}
      </p>
    </div>
  );
};
