import type { ReactNode } from "react";
import { MarkedQuote } from "../../components/MarkedQuote";
import { Sheet } from "../../components/Sheet";

// Room on the right of the page for the reviewer's margin notes (bracket + leader + note).
const besideMargin = "sm:mr-[12.5rem]";

const Section = ({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) => (
  <section className={`mt-6 ${className}`}>
    <p className={`border-b border-ink pb-0.5 text-[0.75rem] font-bold tracking-[0.12em] uppercase ${besideMargin}`}>
      {title}
    </p>
    <div className="mt-2.5">{children}</div>
  </section>
);

const Job = ({ employer, title, dates, children }: { employer: string; title: string; dates: string; children: ReactNode }) => (
  <div className="mt-3.5 first:mt-0">
    <p className={`flex flex-wrap justify-between gap-x-4 ${besideMargin}`}>
      <span>
        <b>{employer}</b> · {title}
      </span>
      <span className="tabular-nums">{dates}</span>
    </p>
    <ul className="mt-1 list-disc space-y-1 pl-[1.1em] marker:text-ink-soft">{children}</ul>
  </div>
);

const Line = ({ children }: { children: ReactNode }) => <li className={besideMargin}>{children}</li>;

/** A fictional resume, printed and already marked up against the question on the left. */
export const DemoResume = () => (
  <Sheet stacked className="w-full max-w-[46rem]">
    <figure className="text-pretty px-5 pt-6 pb-6 font-print text-[0.875rem] leading-normal text-ink sm:px-12 sm:pt-12 sm:pb-8">
      <div className={besideMargin}>
        <p className="text-[1.75rem] leading-none font-bold tracking-[0.02em] uppercase">Dana Whitcombe</p>
        <p className="mt-1.5 text-[0.9375rem]">Senior Frontend Engineer</p>
        <p className="mt-1 hidden text-ink-soft sm:block">Rotterdam · dana.whitcombe@example.com</p>
      </div>

      {/* On a phone the printout is cropped to start at Experience, so the first highlighted
          quote sits near the first scroll; the summary and contact line are the parts a
          reviewer skims, and the name stays to say whose resume it is. */}
      <Section title="Summary" className="hidden sm:block">
        <p className={besideMargin}>
          Frontend engineer with over ten years of building browser software for operations teams: dispatch consoles, clinic
          scheduling and quoting tools. Happiest where a dense interface has to stay fast, accessible and easy to change.
        </p>
      </Section>

      <Section title="Experience">
        <Job employer="Quillmark Freight Co." title="Frontend Lead" dates="2022 – present">
          <li>
            <MarkedQuote note="Led a team of 5 · p.1" delayMs={350}>
              Led a team of 5 frontend engineers through a full rewrite of the dispatch console, shipped in four releases
              without downtime.
            </MarkedQuote>
          </li>
          <Line>
            Cut the planner view&rsquo;s median load from 6.1 s to 1.4 s by moving route data into a web worker and
            virtualising the shipment tables.
          </Line>
          <Line>Set up the accessibility review every release now passes before it ships.</Line>
        </Job>
        <Job employer="Quillmark Freight Co." title="Senior Frontend Engineer" dates="2019 – 2022">
          <li>
            <MarkedQuote note="React since 2019 · p.1" delayMs={950}>
              Built and maintained the React component library used by four product teams, from its first release in 2019.
            </MarkedQuote>
          </li>
          <Line>Wrote the migration guide that moved 140 screens off a legacy grid without a feature freeze.</Line>
        </Job>
        <Job employer="Northbeam Clinics" title="Frontend Engineer" dates="2016 – 2019">
          <li>
            <MarkedQuote note="React, 2017–19 · p.1" delayMs={1550}>
              Shipped the patient booking portal in React and TypeScript (2017–2019), used across 40 clinics.
            </MarkedQuote>
          </li>
          <Line>Replaced a paper rota with a scheduling tool that nurses used on shared ward tablets.</Line>
        </Job>
        <Job employer="Halvorsen & Pike Insurance" title="Junior Web Developer" dates="2015 – 2016">
          <Line>Maintained quote forms and their validation in jQuery and server-rendered Java templates.</Line>
        </Job>
      </Section>

      <Section title="Skills">
        <p className={besideMargin}>
          TypeScript, React, Node.js, CSS, accessibility (WCAG 2.1), Playwright, PostgreSQL, design systems
        </p>
      </Section>

      <Section title="Education">
        <p className={`flex flex-wrap justify-between gap-x-4 ${besideMargin}`}>
          <span>BSc Computer Science, Hanzevoort University of Applied Sciences</span>
          <span className="tabular-nums">2015</span>
        </p>
      </Section>

      <figcaption className="mt-10 flex justify-between border-t border-rule pt-2 font-sans text-[0.75rem] text-ink-soft">
        <span>Fictional resume for demo purposes</span>
        <span className="tabular-nums">p.1</span>
      </figcaption>
    </figure>
  </Sheet>
);
