import type { ReactNode } from "react";

export type HighlightTiming = {
  /** When this stroke starts drawing on load, so several quotes are marked one after another. */
  delayMs?: number;
  /** Already drawn: no swipe on load. */
  still?: boolean;
};

/** Fluorescent highlighter over a quoted line. */
export const Highlight = ({ children, delayMs = 0, still = false }: HighlightTiming & { children: ReactNode }) =>
  still ? (
    <mark className="highlight animate-none">{children}</mark>
  ) : (
    <mark className="highlight" style={{ animationDelay: `${delayMs}ms` }}>
      {children}
    </mark>
  );
