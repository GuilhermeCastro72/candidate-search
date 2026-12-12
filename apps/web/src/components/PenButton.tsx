import type { ButtonHTMLAttributes } from "react";

/** The primary action, in ballpoint blue. While `busy` it is disabled and marked busy for assistive tech. */
export const PenButton = ({
  busy = false,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) => (
  <button
    {...props}
    disabled={busy || props.disabled}
    aria-busy={busy || undefined}
    className={`inline-flex min-h-12 items-center justify-center rounded-[3px] bg-pen px-6 text-base font-semibold tracking-[-0.005em] text-white shadow-[0_1px_1px_rgb(22_23_21/0.18),0_8px_18px_-10px_rgb(35_73_179/0.9)] transition-[background-color,transform] duration-150 ease-out hover:bg-pen-deep active:translate-y-px disabled:cursor-progress disabled:bg-pen-deep ${className}`}
  />
);
