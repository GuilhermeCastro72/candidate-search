import type { FormEvent } from "react";
import { useState } from "react";
import type { Credentials } from "../../api/hooks";
import { FormError } from "../../components/FormError";
import { PenButton } from "../../components/PenButton";
import { Field } from "./Field";

type CredentialsFormProps = {
  submitLabel: string;
  busyLabel: string;
  passwordAutoComplete: "current-password" | "new-password";
  passwordHint?: string;
  busy: boolean;
  error: Error | null;
  onSubmit: (credentials: Credentials) => void;
};

/** Email and password, submitted as-is so the API's own validation message is the one shown. */
export const CredentialsForm = ({
  submitLabel,
  busyLabel,
  passwordAutoComplete,
  passwordHint,
  busy,
  error,
  onSubmit,
}: CredentialsFormProps) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit({ email, password });
  };

  return (
    <form noValidate onSubmit={submit} className="mt-8 flex flex-col gap-6 font-sans">
      <Field
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        spellCheck={false}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Field
        label="Password"
        type="password"
        name="password"
        autoComplete={passwordAutoComplete}
        hint={passwordHint}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      {error && <FormError message={error.message} />}
      <PenButton type="submit" busy={busy} className="mt-1 w-full">
        {busy ? busyLabel : submitLabel}
      </PenButton>
    </form>
  );
};
