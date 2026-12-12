import { COPY } from "@cs/shared";
import bcrypt from "bcryptjs";
import { z } from "zod";

const COST = 10;
const BCRYPT_MAX_BYTES = 72;

// Compared against when there is no hash, so an unknown email takes as long as a wrong password.
const DUMMY_HASH = "$2b$10$9NpDSl09gkMPna.0DF4ZgOJJ1TEQwCK5ADxjeY11vhckc0eseb176";

export const passwordSchema = z
  .string({ error: COPY.passwordRequired })
  .min(8, COPY.passwordTooShort)
  .refine((password) => Buffer.byteLength(password) <= BCRYPT_MAX_BYTES, COPY.passwordTooLong);

export const hashPassword = (password: string): Promise<string> => bcrypt.hash(password, COST);

/** Pass null when no account matches; the result is then always false but takes the same time. */
export const verifyPassword = async (password: string, hash: string | null): Promise<boolean> => {
  const matches = await bcrypt.compare(password, hash ?? DUMMY_HASH);
  return hash !== null && matches;
};
