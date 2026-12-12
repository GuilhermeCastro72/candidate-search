import type { AuthUser } from "@cs/shared";

let current: AuthUser | null = null;

/**
 * The fake server's session: who `/api/auth/me` answers with. Sign-in handlers set it and
 * logout clears it, so the app's refetches of `me` agree with what the test just did.
 */
export const testSession = {
  user: (): AuthUser | null => current,
  signIn: (user: AuthUser): AuthUser => {
    current = user;
    return user;
  },
  signOut: (): void => {
    current = null;
  },
};
