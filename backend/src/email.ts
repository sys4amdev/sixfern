import type { ContactInput } from "../../shared/schema";
import type { AppEnv } from "./auth";

type EmailEnv = Pick<
  AppEnv["Bindings"],
  "RESEND_API_KEY" | "CONTACT_TO_EMAIL" | "CONTACT_FROM_EMAIL"
>;

export function isEmailConfigured(env: EmailEnv): boolean {
  return Boolean(
    env.RESEND_API_KEY && env.CONTACT_TO_EMAIL && env.CONTACT_FROM_EMAIL,
  );
}

// Sends the contact message through Resend's REST API. Throws on any failure.
export async function sendContactEmail(
  env: EmailEnv,
  input: ContactInput,
): Promise<void> {
  if (!isEmailConfigured(env)) throw new Error("Email is not configured");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.CONTACT_FROM_EMAIL,
      to: [env.CONTACT_TO_EMAIL],
      reply_to: input.email, // hit "Reply" to answer the visitor
      subject: `[sixfern.com] ${input.subject}`,
      text: `From: ${input.name} <${input.email}>\n\n${input.message}`, // plain text only
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok)
    throw new Error(`Resend error ${res.status}: ${await res.text()}`);
}
