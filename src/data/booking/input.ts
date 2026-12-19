import { z } from "zod";

// Shared by the details form and the server action, so no server imports here.

export const GOALS = [
  "Build strength",
  "Lose fat",
  "Move without pain",
  "Sport performance",
] as const;

export const CONTACT_LIMITS = {
  name: 100,
  email: 254,
  phone: 30,
  notes: 500,
} as const;

const line = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^\P{Cc}*$/u);

export const bookingInputSchema = z.strictObject({
  serviceId: z.string().min(1).max(100),
  startsAt: z.iso.datetime(),
  name: line(CONTACT_LIMITS.name).min(1, "Enter your full name."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(CONTACT_LIMITS.email)
    .pipe(z.email("Enter a valid email address.")),
  phone: line(CONTACT_LIMITS.phone).refine(
    (value) => value.replace(/\D/g, "").length >= 7,
    "Enter a valid phone number.",
  ),
  goal: z.enum(GOALS),
  notes: line(CONTACT_LIMITS.notes),
  agreed: z.literal(true, "Agree to the policy to continue."),
});

export type BookingInput = z.infer<typeof bookingInputSchema>;
