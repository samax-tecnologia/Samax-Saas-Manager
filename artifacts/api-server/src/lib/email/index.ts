import { EMAIL_PROVIDER, type EmailProviderName } from "./provider";
import { resendAdapter } from "./adapters/resend";
import type {
  EmailProviderAdapter,
  SendEmailParams,
  SendEmailResult,
} from "./types";

const ADAPTERS: Record<EmailProviderName, EmailProviderAdapter> = {
  resend: resendAdapter,
};

const selectedAdapter = ADAPTERS[EMAIL_PROVIDER];
if (!selectedAdapter) {
  throw new Error(
    `Unsupported EMAIL_PROVIDER: "${EMAIL_PROVIDER}". Known providers: ${Object.keys(ADAPTERS).join(", ")}`,
  );
}

export const emailProvider: EmailProviderAdapter = selectedAdapter;

export function sendEmail(params: SendEmailParams): Promise<SendEmailResult> {
  return emailProvider.sendEmail(params);
}

export { EMAIL_PROVIDER } from "./provider";
export type { EmailProviderName } from "./provider";
export type {
  EmailProviderAdapter,
  InboundAttachment,
  InboundParseResult,
  InboundRequestInput,
  NormalizedInboundEmail,
  SendEmailParams,
  SendEmailResult,
} from "./types";
export type { EmailProviderName as ProviderName } from "./provider";
