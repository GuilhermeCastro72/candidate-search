import type { ReactNode } from "react";
import { MarkedQuote } from "../../components/MarkedQuote";
import { PenStrike } from "../../components/PenStrike";
import { PenUnderline } from "../../components/PenUnderline";

type StripProps = { title: string; body: string; children: ReactNode; className?: string };

/** A strip of paper: the claim in interface type, the printout that shows it beside it. */
const Strip = ({ title, body, children, className = "" }: StripProps) => (
  <li
    className={`grid gap-x-10 gap-y-5 bg-paper px-6 py-7 shadow-sheet sm:px-10 sm:py-9 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] ${className}`}
  >
    <div>
      <h3 className="text-xl leading-tight font-semibold tracking-[-0.015em]">{title}</h3>
      <p className="mt-2.5 max-w-[46ch] leading-relaxed text-ink-soft">{body}</p>
    </div>
    <div className="font-print text-[0.9375rem] leading-normal">{children}</div>
  </li>
);

const Caption = ({ children }: { children: ReactNode }) => (
  <p className="mb-2 font-sans text-xs text-ink-soft">{children}</p>
);

export const Principles = () => (
  <section aria-labelledby="principles-heading" className="mx-auto max-w-[90rem] px-6 lg:px-12">
    <h2 id="principles-heading" className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em]">
      What comes back when you ask
    </h2>
    <ul className="mt-8 space-y-6">
      <Strip
        title="Every match carries its quote and page."
        body="Each candidate comes back with the lines from their resume that answer your question, linked to the exact spot. A quote that doesn't check out against the resume text is dropped, and a match left without one isn't shown."
        className="lg:mr-16"
      >
        <Caption>Fictional resume · Tomás Ferreira, page 2</Caption>
        <MarkedQuote note="Ran on-call · p.2" still>
          Ran the on-call rotation for the payments team and wrote its incident playbook.
        </MarkedQuote>
      </Strip>
      <Strip
        title="No scores. No ranking."
        body="There is no fit score and no top candidate. It finds and cites; you read the evidence and make the call."
        className="lg:ml-16"
      >
        <Caption>What it will never print</Caption>
        <p className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
          <PenStrike>Fit score: 87 / 100</PenStrike>
          <PenStrike>Rank: 1 of 24</PenStrike>
          <span className="font-sans text-[0.8125rem] font-medium text-pen">You decide.</span>
        </p>
      </Strip>
      <Strip
        title="It says so when nothing matches."
        body="If the resumes don't support an answer, that is the answer you get, not the closest stretch."
        className="lg:mr-8"
      >
        <Caption>Fictional answer</Caption>
        <p className="relative inline-block pb-1.5 text-pen">
          <span className="text-ink">No resume in this role mentions Kubernetes.</span>
          <PenUnderline />
        </p>
        <p className="mt-2 font-sans text-[0.8125rem] font-medium text-pen">Nothing to quote, so nothing is claimed.</p>
      </Strip>
    </ul>
  </section>
);
