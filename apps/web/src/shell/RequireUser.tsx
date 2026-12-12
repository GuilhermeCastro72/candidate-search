import { Navigate, Outlet } from "react-router";
import { ApiError } from "../api/client";
import { useMe } from "../api/hooks";
import { FormError } from "../components/FormError";

const errorMessage = (error: Error) => (error instanceof ApiError ? error.message : "Couldn't check your session.");

/** Renders its child routes for a signed-in user and sends everyone else to the landing page. */
export const RequireUser = () => {
  const me = useMe();

  // Once the user is known, keep showing their page even if a later refetch fails
  // (the free API host sleeps); only an unanswered first check is an error.
  if (me.data === undefined && me.isError) {
    return (
      <div className="flex flex-col items-start gap-4 px-6 py-10 lg:px-12">
        <FormError message={errorMessage(me.error)} />
        <button type="button" className="font-medium text-pen underline" onClick={() => void me.refetch()}>
          Try again
        </button>
      </div>
    );
  }
  if (me.data === undefined) {
    return (
      <p role="status" className="px-6 py-10 text-ink-soft lg:px-12">
        Checking your session…
      </p>
    );
  }
  if (me.data === null) return <Navigate to="/" replace />;
  return <Outlet />;
};
