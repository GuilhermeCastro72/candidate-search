import type { ReactNode } from "react";
import { Sheet } from "../../components/Sheet";
import { Wordmark } from "../../components/Wordmark";

type AuthSheetProps = {
  title: string;
  /** The printed name of the form, shown in its header and footer, e.g. "Account sign-up". */
  formName: string;
  children: ReactNode;
  links: ReactNode;
};

/** One printed form on a sheet of paper lying on the desk. */
export const AuthSheet = ({ title, formName, children, links }: AuthSheetProps) => (
  <div className="min-h-dvh bg-desk px-6 pt-6 pb-16 lg:px-12">
    <header>
      <Wordmark />
    </header>
    <main className="mt-8 lg:mt-12">
      {/* Paper proportions, but on large screens no taller than the viewport, so the whole form
          down to its printed footer is in view. Content height still wins over the cap. */}
      <Sheet className="mx-auto w-full max-w-[36rem]">
        <div className="flex flex-col px-7 pt-7 pb-6 font-print sm:aspect-[1/1.414] sm:px-14 lg:aspect-auto lg:h-[min(calc(100dvh-9rem),50.9rem)] lg:min-h-fit sm:pt-12 sm:pb-10">
          <p className="flex justify-between border-b-[3px] border-double border-ink pb-1.5 text-[0.8125rem]">
            <b>Candidate Search</b>
            <span>{formName}</span>
          </p>
          <h1 className="mt-7 text-[2.25rem] leading-none font-bold tracking-[-0.01em]">{title}</h1>
          {children}
          <div className="mt-8 font-sans text-[0.9375rem] text-ink-soft">{links}</div>
          <p className="mt-10 flex justify-between border-t border-rule pt-2 font-sans text-xs text-ink-soft sm:mt-auto">
            <span>{formName}</span>
            <span className="tabular-nums">p.1</span>
          </p>
        </div>
      </Sheet>
    </main>
  </div>
);
