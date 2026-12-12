import type { ReactNode } from "react";
import { Sheet } from "../../components/Sheet";
import { Wordmark } from "../../components/Wordmark";

type AuthSheetProps = { title: string; children: ReactNode; footer: ReactNode };

/** One printed form lying on the desk. */
export const AuthSheet = ({ title, children, footer }: AuthSheetProps) => (
  <div className="min-h-dvh bg-desk px-6 pt-6 pb-16 lg:px-12">
    <header>
      <Wordmark />
    </header>
    <main className="mt-[clamp(2rem,9vh,6rem)]">
      <Sheet className="mx-auto max-w-[29rem]">
        <div className="px-7 pt-9 pb-8 sm:px-11 sm:pt-11 sm:pb-10">
          <h1 className="border-b border-ink pb-2 font-print text-[2rem] leading-none font-bold">{title}</h1>
          {children}
          <div className="mt-8 border-t border-rule pt-4 text-[0.9375rem] text-ink-soft">{footer}</div>
        </div>
      </Sheet>
    </main>
  </div>
);
