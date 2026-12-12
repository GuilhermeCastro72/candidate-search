import { Link } from "react-router";

/** The product name, set on the desk, linking home. */
export const Wordmark = () => (
  <Link to="/" className="inline-flex items-baseline gap-1 text-[0.9375rem] font-semibold tracking-[-0.01em] text-ink no-underline">
    <span className="bg-highlight px-1 mix-blend-multiply">Candidate</span>
    <span>Search</span>
  </Link>
);
