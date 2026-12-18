import { describe, expect, it } from "vitest";
import {
  HEADER_SIGNATURE,
  HEADER_TIMESTAMP,
  REPLAY_WINDOW_SECONDS,
  signWebhookPayload,
  timingSafeEqualHex,
  verifyWebhookSignature,
} from "../../../convex/lib/hmac";

const TEST_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("HMAC-SHA256 webhook signing & verification", () => {
  it("signs and verifies a JSON payload within the replay window", async () => {
    const rawBody = JSON.stringify({
      loanRequestId: "loan_123",
      status: "sent",
    });
    const now = 1_760_000_000;
    const signed = await signWebhookPayload(rawBody, TEST_SECRET, now);

    expect(signed.signature).toMatch(/^v1=[0-9a-f]{64}$/);
    expect(signed.timestamp).toBe(String(now));
    expect(signed.headers[HEADER_SIGNATURE]).toBe(signed.signature);
    expect(signed.headers[HEADER_TIMESTAMP]).toBe(String(now));

    const result = await verifyWebhookSignature({
      rawBody,
      signatureHeader: signed.signature,
      timestampHeader: signed.timestamp,
      secret: TEST_SECRET,
      nowSeconds: now + 30,
    });

    expect(result).toEqual({ ok: true });
  });

  it("signs and verifies empty-body GET requests", async () => {
    const now = 1_760_000_000;
    const signed = await signWebhookPayload("", TEST_SECRET, now);

    const result = await verifyWebhookSignature({
      rawBody: "",
      signatureHeader: signed.signature,
      timestampHeader: signed.timestamp,
      secret: TEST_SECRET,
      nowSeconds: now,
    });

    expect(result).toEqual({ ok: true });
  });

  it("rejects tampered bodies and mismatched secrets", async () => {
    const now = 1_760_000_000;
    const signed = await signWebhookPayload('{"ok":true}', TEST_SECRET, now);

    const tamperedBody = await verifyWebhookSignature({
      rawBody: '{"ok":false}',
      signatureHeader: signed.signature,
      timestampHeader: signed.timestamp,
      secret: TEST_SECRET,
      nowSeconds: now,
    });
    expect(tamperedBody).toEqual({ ok: false, reason: "signature_mismatch" });

    const wrongSecret = await verifyWebhookSignature({
      rawBody: '{"ok":true}',
      signatureHeader: signed.signature,
      timestampHeader: signed.timestamp,
      secret: "different_secret",
      nowSeconds: now,
    });
    expect(wrongSecret).toEqual({ ok: false, reason: "signature_mismatch" });
  });

  it("enforces the 5-minute replay window inclusively at 300s and rejects 301s", async () => {
    const rawBody = '{"event":"overdue_reminder"}';
    const signedAt = 1_760_000_000;
    const signed = await signWebhookPayload(rawBody, TEST_SECRET, signedAt);

    const atBoundary = await verifyWebhookSignature({
      rawBody,
      signatureHeader: signed.signature,
      timestampHeader: signed.timestamp,
      secret: TEST_SECRET,
      nowSeconds: signedAt + REPLAY_WINDOW_SECONDS,
    });
    expect(atBoundary).toEqual({ ok: true });

    const tooOld = await verifyWebhookSignature({
      rawBody,
      signatureHeader: signed.signature,
      timestampHeader: signed.timestamp,
      secret: TEST_SECRET,
      nowSeconds: signedAt + REPLAY_WINDOW_SECONDS + 1,
    });
    expect(tooOld).toEqual({ ok: false, reason: "timestamp_out_of_window" });

    const tooFarFuture = await verifyWebhookSignature({
      rawBody,
      signatureHeader: signed.signature,
      timestampHeader: signed.timestamp,
      secret: TEST_SECRET,
      nowSeconds: signedAt - REPLAY_WINDOW_SECONDS - 1,
    });
    expect(tooFarFuture).toEqual({
      ok: false,
      reason: "timestamp_out_of_window",
    });
  });

  it("rejects missing headers, non-numeric timestamps, and malformed signatures", async () => {
    const signed = await signWebhookPayload("{}", TEST_SECRET, 1_760_000_000);

    expect(
      await verifyWebhookSignature({
        rawBody: "{}",
        signatureHeader: null,
        timestampHeader: signed.timestamp,
        secret: TEST_SECRET,
      }),
    ).toEqual({ ok: false, reason: "missing_headers" });

    expect(
      await verifyWebhookSignature({
        rawBody: "{}",
        signatureHeader: signed.signature,
        timestampHeader: "not-a-timestamp",
        secret: TEST_SECRET,
      }),
    ).toEqual({ ok: false, reason: "invalid_timestamp" });

    expect(
      await verifyWebhookSignature({
        rawBody: "{}",
        signatureHeader: "sha256=deadbeef",
        timestampHeader: signed.timestamp,
        secret: TEST_SECRET,
        nowSeconds: 1_760_000_000,
      }),
    ).toEqual({ ok: false, reason: "invalid_signature_format" });

    expect(
      await verifyWebhookSignature({
        rawBody: "{}",
        signatureHeader: signed.signature,
        timestampHeader: signed.timestamp,
        secret: "",
      }),
    ).toEqual({ ok: false, reason: "missing_secret" });
  });

  it("compares 64-char hex digests in constant time", () => {
    const a = "a".repeat(64);
    const b = "a".repeat(63) + "b";
    expect(timingSafeEqualHex(a, a.toUpperCase())).toBe(true);
    expect(timingSafeEqualHex(a, b)).toBe(false);
    expect(timingSafeEqualHex("abc", "abc")).toBe(false);
    expect(timingSafeEqualHex("z".repeat(64), "z".repeat(64))).toBe(false);
  });
});
