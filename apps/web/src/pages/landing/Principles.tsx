import type { ReactNode } from "react";
import { LeaderLine } from "../../components/LeaderLine";
import { MarkedQuote } from "../../components/MarkedQuote";
import { PenStrike } from "../../components/PenStrike";
import { PenUnderline } from "../../components/PenUnderline";

type ClaimProps = { title: string; body: string; caption: string; children: ReactNode };

/**
 * A claim written on the desk, tied by a pen leader line to a strip cut from a printout:
 * the strip is only as wide and tall as the excerpt it carries.
 */
const Claim = ({ title, body, caption, children }: ClaimProps) => (
  <li className="grid gap-x-14 gap-y-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
    <div className="lg:pt-2">
      <div className="flex items-center gap-4">
        <h3 className="text-xl leading-tight font-semibold tracking-[-0.015em]">{title}</h3>
        <LeaderLine className="hidden min-w-10 flex-1 lg:-mr-14 lg:block" />
      </div>
      <p className="mt-2.5 max-w-[46ch] leading-relaxed text-ink-soft">{body}</p>
    </div>
    <figure className="justify-self-start">
      <div className="w-fit max-w-full bg-paper px-5 py-3 font-print text-[0.9375rem] leading-normal shadow-sheet sm:max-w-[42rem]">
        {children}
      </div>
      <figcaption className="mt-2 text-xs text-ink-soft">{caption}</figcaption>
    </figure>
  </li>
);

export const Principles = () => (
  <section aria-labelledby="principles-heading" className="mx-auto max-w-[90rem] px-6 lg:px-12">
    <h2 id="principles-heading" className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em]">
      What comes back when you ask
    </h2>
    <ul className="mt-10 space-y-14">
      <Claim
        title="Every match carries its quote and page."
        body="Each candidate comes back with the lines from their resume that answer your question, linked to the exact spot. A quote that doesn't check out against the resume text is dropped, and a match left without one isn't shown."
        caption="Cut from a fictional resume: Tomás Ferreira, page 2"
      >
        {/* A fixed measure (17rem of quote plus the 12.5rem margin) so the bracket closes on the text. */}
        <div className="sm:w-[29.5rem]">
          <MarkedQuote note="Ran on-call · p.2" still>
            Ran the on-call rotation for the payments team and wrote its incident playbook.
          </MarkedQuote>
        </div>
      </Claim>
      <Claim
        title="No scores. No ranking."
        body="There is no fit score and no top candidate. It finds and cites; you read the evidence and make the call."
        caption="What it will never print"
      >
        <p className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
          <PenStrike>Fit score: 87 / 100</PenStrike>
          <PenStrike>Rank: 1 of 24</PenStrike>
          <span className="font-sans text-[0.8125rem] font-medium text-pen">You decide.</span>
        </p>
      </Claim>
      <Claim
        title="It says so when nothing matches."
        body="If the resumes don't support an answer, that is the answer you get, not the closest stretch."
        caption="Cut from a fictional answer"
      >
        <p className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <span className="relative inline-block pb-1.5 text-pen">
            <span className="text-ink">No resume in this role mentions Kubernetes.</span>
            <PenUnderline />
          </span>
          <span className="font-sans text-[0.8125rem] font-medium text-pen">Nothing to quote, nothing claimed.</span>
        </p>
      </Claim>
    </ul>
  </section>
);
