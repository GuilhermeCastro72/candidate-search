import { COPY } from "@cs/shared";

const REPO_URL = "https://github.com/GuilhermeCastro72/candidate-search";

/** The demo notice and the way to the source. */
export const LandingFooter = () => (
  <footer className="mx-auto mt-20 max-w-[90rem] px-6 pb-12 lg:px-12">
    <div className="border-t border-desk-edge pt-6">
      <p className="font-semibold">{COPY.demoWarning}</p>
      <p className="mt-1 max-w-[62ch] text-ink-soft">
        Guest sessions and everything in them are deleted after 24 hours. Every resume in the demo is fictional.
      </p>
      <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-soft">
        <span>Candidate Search, a portfolio project</span>
        <a href={REPO_URL} className="font-semibold text-pen underline hover:text-pen-deep hover:decoration-2">
          Source on GitHub
        </a>
      </p>
    </div>
  </footer>
);
