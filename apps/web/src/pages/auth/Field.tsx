import type { InputHTMLAttributes } from "react";
import { useId } from "react";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string };

/** A labelled line on the printed form. */
export const Field = ({ label, hint, ...input }: FieldProps) => {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hint ? hintId : undefined}
        className="h-11 rounded-none border-0 border-b-[1.5px] border-ink bg-paper-shade px-2.5 font-print text-[1.0625rem] text-ink transition-colors duration-150 focus:border-pen focus:bg-paper focus:outline-2 focus:outline-offset-2 focus:outline-pen"
        {...input}
      />
      {hint && (
        <p id={hintId} className="text-[0.8125rem] text-ink-soft">
          {hint}
        </p>
      )}
    </div>
  );
};
