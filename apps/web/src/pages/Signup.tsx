import { COPY } from "@cs/shared";
import { useNavigate } from "react-router";
import { useSignup } from "../api/hooks";
import { PenLink } from "../components/PenLink";
import { AuthSheet } from "./auth/AuthSheet";
import { CredentialsForm } from "./auth/CredentialsForm";

export const Signup = () => {
  const signup = useSignup();
  const navigate = useNavigate();
  return (
    <AuthSheet
      title="Sign up"
      formName="New account"
      links={
        <>
          Have an account?{" "}
          <PenLink to="/login">
            Log in
          </PenLink>
          .
        </>
      }
    >
      <p className="mt-6 border border-ink px-4 py-3 text-[1.0625rem] leading-snug font-bold">
        {COPY.demoWarning}
      </p>
      <CredentialsForm
        submitLabel="Sign up"
        busyLabel="Signing up…"
        passwordAutoComplete="new-password"
        passwordHint="At least 8 characters."
        busy={signup.isPending}
        error={signup.error}
        onSubmit={(credentials) => signup.mutate(credentials, { onSuccess: () => navigate("/roles") })}
      />
    </AuthSheet>
  );
};
