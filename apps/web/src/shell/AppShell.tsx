import { Outlet, useNavigate } from "react-router";
import { useLogout } from "../api/hooks";
import { FormError } from "../components/FormError";
import { Wordmark } from "../components/Wordmark";
import { useSignedInUser } from "./useSignedInUser";

const Identity = () => {
  const user = useSignedInUser();
  return (
    <p className="text-sm text-ink-soft">
      Signed in as <span className="font-semibold text-ink">{user.isGuest ? "Guest" : user.email}</span>
    </p>
  );
};

const LogoutButton = () => {
  const logout = useLogout();
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={logout.isPending}
        onClick={() => logout.mutate(undefined, { onSuccess: () => navigate("/", { replace: true }) })}
        className="min-h-10 px-1 text-sm font-semibold text-pen underline decoration-1 underline-offset-[0.25em] hover:text-pen-deep hover:decoration-2 disabled:cursor-progress"
      >
        {logout.isPending ? "Logging out…" : "Log out"}
      </button>
      {logout.isError && <FormError message={logout.error.message} />}
    </div>
  );
};

/** The desk every signed-in page sits on: the name, who is signed in, and a way out. */
export const AppShell = () => (
  <div className="min-h-dvh bg-desk">
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-4 lg:px-12">
      <Wordmark />
      <div className="flex items-center gap-5">
        <Identity />
        <LogoutButton />
      </div>
    </header>
    <main className="px-6 pt-6 pb-16 lg:px-12">
      <Outlet />
    </main>
  </div>
);
