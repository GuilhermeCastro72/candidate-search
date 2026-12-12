import { Navigate } from "react-router";
import { useMe } from "../api/hooks";
import { PenNote } from "../components/PenNote";
import { Wordmark } from "../components/Wordmark";
import { DemoResume } from "./landing/DemoResume";
import { LandingFooter } from "./landing/LandingFooter";
import { Principles } from "./landing/Principles";
import { TryDemo } from "./landing/TryDemo";

const Pitch = () => (
  <div className="flex flex-col lg:sticky lg:top-0 lg:self-start lg:pt-0">
    <header>
      <Wordmark />
    </header>
    <h1 className="mt-8 lg:mt-[clamp(2rem,11vh,7rem)] max-w-[15ch] text-[clamp(2.375rem,1.3rem+2.6vw,3.75rem)] leading-[1.03] font-semibold tracking-[-0.03em]">
      Every matching candidate, with the line that proves it.
    </h1>
    <p className="mt-6 max-w-[36rem] text-[1.0625rem] leading-relaxed text-ink-soft">
      Upload a role&rsquo;s resumes and ask in plain English. Candidate Search checks every resume and returns each
      candidate who fits, with the quoted line and the page it came from. It never scores or ranks anyone: you read the
      evidence and decide.
    </p>
    <div className="mt-8">
      <PenNote>Who has 3+ years of React and has led a team?</PenNote>
    </div>
    <div className="mt-7">
      <TryDemo />
    </div>
  </div>
);

/** The landing page; a visitor already known to be signed in goes straight to their roles. */
export const Landing = () => {
  // While the session check is pending the landing shows, so a first visit never flashes.
  const { data: user } = useMe();
  if (user) return <Navigate to="/roles" replace />;
  return <LandingPage />;
};

const LandingPage = () => (
  <div className="min-h-dvh overflow-x-clip bg-desk">
    <main>
      <div
        data-landing-hero
        className="mx-auto grid max-w-[90rem] gap-x-14 gap-y-8 sm:gap-y-14 px-6 pt-6 pb-24 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:px-12"
      >
        <Pitch />
        <div className="lg:pt-12">
          <DemoResume />
        </div>
      </div>
      <Principles />
    </main>
    <LandingFooter />
  </div>
);
