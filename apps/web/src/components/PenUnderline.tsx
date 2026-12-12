/** One pen stroke under a line of text, in the text's own colour. Place inside a `relative` parent. */
export const PenUnderline = () => (
  <svg
    aria-hidden="true"
    className="pointer-events-none absolute bottom-0 left-0 h-2 w-full"
    viewBox="0 0 200 8"
    preserveAspectRatio="none"
  >
    <path
      d="M1 5.5 C 50 2.5, 120 2, 199 4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);
