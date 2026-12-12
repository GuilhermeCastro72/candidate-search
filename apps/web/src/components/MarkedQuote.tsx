import type { ReactNode } from "react";
import { Highlight } from "./Highlight";
import type { HighlightTiming } from "./Highlight";

type MarkedQuoteProps = HighlightTiming & {
  children: ReactNode;
  /** The reviewer's margin note, e.g. "Led a team of 5 · p.1". */
  note: string;
};

const Bracket = () => (
  <svg aria-hidden="true" className="absolute inset-0 h-full w-full text-pen" viewBox="0 0 10 100" preserveAspectRatio="none">
    <path
      d="M1 2 H8 V98 H1"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);

const LeaderLine = () => (
  <svg aria-hidden="true" className="h-2 w-full text-pen" viewBox="0 0 100 8" preserveAspectRatio="none">
    <line x1="0" y1="4" x2="100" y2="4" stroke="currentColor" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
  </svg>
);

const HookLine = () => (
  <svg aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 text-pen" viewBox="0 0 12 12">
    <path d="M1.5 0 V7.5 H11" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

/**
 * A highlighted line of a resume, bracketed in ballpoint with a note in the margin on a leader line.
 * On narrow sheets the note drops under the quote instead.
 */
export const MarkedQuote = ({ children, note, ...timing }: MarkedQuoteProps) => (
  <div className="marked-quote sm:grid sm:grid-cols-[minmax(0,1fr)_0.75rem_2.25rem_9.5rem] sm:items-stretch">
    <p>
      <Highlight {...timing}>{children}</Highlight>
    </p>
    <span className="relative my-0.5 hidden sm:block">
      <Bracket />
    </span>
    <span className="hidden items-center sm:flex">
      <LeaderLine />
    </span>
    <span className="margin-note mt-1 flex items-start gap-1.5 font-sans text-[0.8125rem] font-medium leading-snug text-pen sm:mt-0 sm:items-center sm:pl-2">
      <span className="sm:hidden">
        <HookLine />
      </span>
      {note}
    </span>
  </div>
);
