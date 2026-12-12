import type { ReactNode } from "react";
import { PenUnderline } from "./PenUnderline";

/** Something the reviewer wrote in ballpoint, underlined with one pen stroke. */
export const PenNote = ({ children }: { children: ReactNode }) => (
  <p className="relative inline-block pb-2 text-base leading-snug sm:text-lg font-medium text-pen">
    {children}
    <PenUnderline />
  </p>
);
