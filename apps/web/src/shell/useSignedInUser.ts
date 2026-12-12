import type { AuthUser } from "@cs/shared";
import { useMe } from "../api/hooks";

/** The current user, for components rendered behind RequireUser. */
export const useSignedInUser = (): AuthUser => {
  const { data } = useMe();
  if (!data) throw new Error("useSignedInUser must be used inside RequireUser");
  return data;
};
