import { useNavigate } from "react-router";
import { useLogin } from "../api/hooks";
import { PenLink } from "../components/PenLink";
import { AuthSheet } from "./auth/AuthSheet";
import { CredentialsForm } from "./auth/CredentialsForm";

export const Login = () => {
  const login = useLogin();
  const navigate = useNavigate();
  return (
    <AuthSheet
      title="Log in"
      formName="Account sign-in"
      links={
        <>
          No account?{" "}
          <PenLink to="/signup">
            Sign up
          </PenLink>{" "}
          or{" "}
          <PenLink to="/">
            try the demo
          </PenLink>
          .
        </>
      }
    >
      <CredentialsForm
        submitLabel="Log in"
        busyLabel="Logging in…"
        passwordAutoComplete="current-password"
        busy={login.isPending}
        error={login.error}
        onSubmit={(credentials) => login.mutate(credentials, { onSuccess: () => navigate("/roles") })}
      />
    </AuthSheet>
  );
};
