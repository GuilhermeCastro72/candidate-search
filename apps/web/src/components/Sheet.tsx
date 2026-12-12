import type { ReactNode } from "react";

type SheetProps = {
  children: ReactNode;
  className?: string;
  /** Lay a second sheet underneath, peeking out at an angle. */
  stacked?: boolean;
};

/** A sheet of white printer paper lying on the desk. */
export const Sheet = ({ children, className = "", stacked = false }: SheetProps) => (
  <div className={`relative ${className}`}>
    {stacked && (
      <div
        aria-hidden="true"
        className="absolute inset-0 translate-x-3 -translate-y-2 rotate-[1.6deg] bg-paper shadow-sheet-under"
      />
    )}
    <div className="relative bg-paper shadow-sheet">{children}</div>
  </div>
);
