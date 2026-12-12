import { PenNote } from "../components/PenNote";
import { Sheet } from "../components/Sheet";
import { useSignedInUser } from "../shell/useSignedInUser";

/** Placeholder for the roles list, which arrives in the next build. */
export const Roles = () => {
  const user = useSignedInUser();
  return (
    <Sheet className="mx-auto max-w-2xl">
      <div className="px-7 py-9 font-print sm:px-12 sm:py-12">
        <h1 className="border-b border-ink pb-2 text-3xl font-bold tracking-[-0.01em]">Roles</h1>
        <p className="mt-5 max-w-[60ch] text-[1.0625rem] leading-relaxed">
          A role is a folder of resumes for one job. Your roles will be listed on this page, each with its resumes and
          the questions you ask about them.
        </p>
        {user.isGuest && (
          <p className="mt-3 max-w-[60ch] text-[1.0625rem] leading-relaxed text-ink-soft">
            This is a guest session. It and everything in it is deleted after 24 hours.
          </p>
        )}
        <div className="mt-8 font-sans">
          <PenNote>The roles list arrives in the next build.</PenNote>
        </div>
      </div>
    </Sheet>
  );
};
