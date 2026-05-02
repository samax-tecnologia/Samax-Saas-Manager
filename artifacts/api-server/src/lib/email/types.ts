export interface InboundAttachment {
  filename: string;
  contentType: string;
  data: Buffer;
}

export interface NormalizedInboundEmail {
  messageId: string | null;
  fromEmail: string;
  fromName: string | null;
  subject: string;
  text: string;
  html: string;
  receivedAt: Date;
  attachments: InboundAttachment[];
}

export type InboundParseResult =
  | { ok: true; email: NormalizedInboundEmail }
  | { ok: false; reason: string };

export interface SendEmailParams {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  from?: string;
  replyTo?: string | string[];
}

export interface SendEmailResult {
  id: string;
}

export interface InboundRequestInput {
  rawBody: Buffer;
  headers: Record<string, string | string[] | undefined>;
}

export interface EmailProviderAdapter {
  readonly name: string;
  verifyAndParseInbound(input: InboundRequestInput): Promise<InboundParseResult>;
  sendEmail(params: SendEmailParams): Promise<SendEmailResult>;
}
