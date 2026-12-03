"use server";

import { z } from "zod";
import { query } from "@/lib/db";

export type SuggestState = { ok: boolean; message: string | null };

// Google's published test secret (always passes) is used only outside production.
const TEST_SECRET = "6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe";
const secret = () =>
  process.env.RECAPTCHA_SECRET_KEY || (process.env.NODE_ENV !== "production" ? TEST_SECRET : null);

const Suggestion = z.object({
  name: z.string().trim().min(1, "Add your name, or any name").max(60),
  from: z.string().trim().max(80).optional(),
  message: z.string().trim().min(3, "Write a few words about the idea").max(1000),
});

async function humanCheck(token: string): Promise<boolean> {
  const key = secret();
  if (!key || !token) return false;
  const res = await fetch("https://www.google.com/recaptcha/api/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret: key, response: token }),
  });
  return res.ok && (await res.json()).success === true;
}

export async function submitSuggestion(_prev: SuggestState, form: FormData): Promise<SuggestState> {
  if (form.get("website")) return { ok: true, message: "Thanks." }; // honeypot: bots fill every field
  const parsed = Suggestion.safeParse({
    name: form.get("name"), from: (form.get("from") as string | null) || undefined, message: form.get("message"),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the form." };
  if (!(await humanCheck(String(form.get("g-recaptcha-response") ?? "")))) {
    return { ok: false, message: "Tick the reCAPTCHA box first." };
  }
  const { name, from, message } = parsed.data;
  await query(`insert into app.suggestions (name, from_where, message) values ($1, $2, $3)`, [name, from ?? null, message]);
  return { ok: true, message: "Thanks, it is on the list." };
}
