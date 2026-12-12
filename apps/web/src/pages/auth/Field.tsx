import type { InputHTMLAttributes } from "react";
import { useId } from "react";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string };

/**
 * A printed label over a ruled answer line. What the visitor writes is in pen, and the
 * line turns to pen while the field has focus.
 */
export const Field = ({ label, hint, ...input }: FieldProps) => {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="font-print text-xs font-bold tracking-[0.1em] uppercase">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hint ? hintId : undefined}
        className="h-11 rounded-none border-0 border-b border-ink bg-transparent px-0.5 font-sans text-[1.0625rem] text-pen transition-[border-color,box-shadow] duration-150 focus:border-pen focus:shadow-[0_1px_0_var(--color-pen)] focus:outline-none"
        {...input}
      />
      {hint && (
        <p id={hintId} className="mt-1.5 font-print text-[0.8125rem] text-ink-soft">
          {hint}
        </p>
      )}
    </div>
  );
};
