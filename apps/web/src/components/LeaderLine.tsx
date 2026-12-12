/** A straight ballpoint line that fills its box horizontally, ending in a small tick. */
export const LeaderLine = ({ className = "" }: { className?: string }) => (
  <svg aria-hidden="true" className={`h-2 text-pen ${className}`} viewBox="0 0 100 8" preserveAspectRatio="none">
    <path
      d="M0 4 H100 M100 1 V7"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);
