import type { ReactNode } from "react";

/** Printed text struck through with one ballpoint line. */
export const PenStrike = ({ children }: { children: ReactNode }) => (
  <span className="relative inline-block">
    <del className="no-underline decoration-transparent">{children}</del>
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 -left-1 h-3 w-[calc(100%+0.5rem)] -translate-y-1/2 text-pen"
      viewBox="0 0 100 12"
      preserveAspectRatio="none"
    >
      <path
        d="M0 8 L100 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  </span>
);
