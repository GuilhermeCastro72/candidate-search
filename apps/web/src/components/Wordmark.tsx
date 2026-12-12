import { Link } from "react-router";
import { PenUnderline } from "./PenUnderline";

/** The product name in ink, underlined once in pen, linking home. */
export const Wordmark = () => (
  <Link
    to="/"
    className="relative inline-block pb-1.5 text-[0.9375rem] font-semibold tracking-[-0.01em] text-ink no-underline"
  >
    Candidate Search
    <span className="text-pen">
      <PenUnderline />
    </span>
  </Link>
);
