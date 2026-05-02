export type EmailProviderName = "resend";

export const EMAIL_PROVIDER: EmailProviderName =
  (process.env["EMAIL_PROVIDER"] as EmailProviderName | undefined) ?? "resend";
