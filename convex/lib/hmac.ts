export const HEADER_SIGNATURE = "X-LendLoop-Signature";
export const HEADER_TIMESTAMP = "X-LendLoop-Timestamp";
export const SIGNATURE_PREFIX = "v1=";
export const REPLAY_WINDOW_SECONDS = 300;

export type AutomationEventType =
  | "request_notification"
  | "overdue_reminder"
  | "workflow_error";

export type VerifySignatureFailureReason =
  | "missing_secret"
  | "missing_headers"
  | "invalid_timestamp"
  | "timestamp_out_of_window"
  | "invalid_signature_format"
  | "signature_mismatch";

export type VerifySignatureResult =
  | { ok: true }
  | { ok: false; reason: VerifySignatureFailureReason };

const HEX_64_PATTERN = /^[0-9a-f]{64}$/i;
const DIGITS_ONLY_PATTERN = /^\d+$/;
const PREFIXED_SIGNATURE_PATTERN = /^v1=([0-9a-f]{64})$/i;

/**
 * Constant-time comparison of two 64-character SHA-256 hex digests.
 */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (!HEX_64_PATTERN.test(a) || !HEX_64_PATTERN.test(b)) {
    return false;
  }
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  let diff = 0;
  for (let i = 0; i < 64; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

export async function computeHmacSha256Hex(
  secret: string,
  message: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuffer = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message),
  );
  return bytesToHex(new Uint8Array(sigBuffer));
}

export async function signWebhookPayload(
  rawBody: string,
  secret: string,
  timestampSeconds: number = Math.floor(Date.now() / 1000),
): Promise<{
  timestamp: string;
  signature: string;
  headers: Record<string, string>;
}> {
  if (!secret) {
    throw new Error("Webhook signing secret is required.");
  }
  const timestamp = String(Math.floor(timestampSeconds));
  const digest = await computeHmacSha256Hex(secret, `${timestamp}.${rawBody}`);
  const signature = `${SIGNATURE_PREFIX}${digest}`;
  return {
    timestamp,
    signature,
    headers: {
      [HEADER_TIMESTAMP]: timestamp,
      [HEADER_SIGNATURE]: signature,
    },
  };
}

export async function verifyWebhookSignature({
  rawBody,
  signatureHeader,
  timestampHeader,
  secret,
  nowSeconds = Math.floor(Date.now() / 1000),
  maxSkewSeconds = REPLAY_WINDOW_SECONDS,
}: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  timestampHeader: string | null | undefined;
  secret: string | null | undefined;
  nowSeconds?: number;
  maxSkewSeconds?: number;
}): Promise<VerifySignatureResult> {
  if (!secret) {
    return { ok: false, reason: "missing_secret" };
  }
  if (!signatureHeader || !timestampHeader) {
    return { ok: false, reason: "missing_headers" };
  }

  const trimmedTs = timestampHeader.trim();
  if (!DIGITS_ONLY_PATTERN.test(trimmedTs)) {
    return { ok: false, reason: "invalid_timestamp" };
  }

  const parsedTs = Number(trimmedTs);
  if (!Number.isSafeInteger(parsedTs)) {
    return { ok: false, reason: "invalid_timestamp" };
  }

  if (Math.abs(nowSeconds - parsedTs) > maxSkewSeconds) {
    return { ok: false, reason: "timestamp_out_of_window" };
  }

  const sigMatch = PREFIXED_SIGNATURE_PATTERN.exec(signatureHeader.trim());
  if (!sigMatch) {
    return { ok: false, reason: "invalid_signature_format" };
  }

  const expectedHex = await computeHmacSha256Hex(
    secret,
    `${trimmedTs}.${rawBody}`,
  );
  if (!timingSafeEqualHex(sigMatch[1]!, expectedHex)) {
    return { ok: false, reason: "signature_mismatch" };
  }

  return { ok: true };
}

export function buildIdempotencyKey(
  eventType: AutomationEventType,
  loanRequestId: string,
  discriminator: string,
): string {
  return `${eventType}:${loanRequestId}:${discriminator}`;
}
