import { PenUnderline } from "./PenUnderline";

/** An error written in red pen. Announced as soon as it appears. */
export const FormError = ({ message }: { message: string }) => (
  <p role="alert" className="relative inline-block pb-1.5 text-[0.9375rem] leading-snug font-medium text-redpen">
    {message}
    <PenUnderline />
  </p>
);
