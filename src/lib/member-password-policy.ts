import { z } from "zod";

// The same contract is used by the form and the server. Do not trim passwords.
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH)
  .max(PASSWORD_MAX_LENGTH);
export const newMemberPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmation: z.string().max(PASSWORD_MAX_LENGTH),
  })
  .strict()
  .refine((value) => value.password === value.confirmation, {
    message: "password_confirmation_mismatch",
    path: ["confirmation"],
  });

export function memberPasswordChecks(password: string, confirmation: string) {
  return {
    minimum: password.length >= PASSWORD_MIN_LENGTH,
    maximum: password.length <= PASSWORD_MAX_LENGTH,
    confirmation: password.length > 0 && password === confirmation,
  };
}
