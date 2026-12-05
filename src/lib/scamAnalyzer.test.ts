import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCybercrimeReportText,
  extractEntitiesFromText,
  hasValidImageMagicBytes,
  MAX_TEXT_LENGTH,
  normalizeScamAnalysis,
  sanitizePlainText,
  validateAnalyzeInput,
} from "./scamAnalyzer";
import { createRateLimiter } from "../server/rateLimiter";

// Valid 1x1 transparent PNG base64
const VALID_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
// Valid minimal JPEG header base64 (FF D8 FF E0 00 10 4A 46 49 46)
const VALID_JPEG_BASE64 = "/9j/4AAQSkZJRg==";
// Valid minimal WebP header base64 (RIFF....WEBP)
const VALID_WEBP_BASE64 = "UklGRgAAAABXRUJQ";

test("validateAnalyzeInput rejects empty, oversized, disallowed MIME, and spoofed magic-byte images", () => {
  const empty = validateAnalyzeInput({ text: "   " });
  assert.equal(empty.valid, false);
  assert.ok(empty.error && empty.error.length > 0);

  const tooLong = validateAnalyzeInput({ text: "a".repeat(MAX_TEXT_LENGTH + 1) });
  assert.equal(tooLong.valid, false);
  assert.match(tooLong.error ?? "", /too long/i);

  const badMime = validateAnalyzeInput({
    imageBase64: "PHN2Zz48L3N2Zz4=",
    imageMimeType: "image/svg+xml",
  });
  assert.equal(badMime.valid, false);
  assert.match(badMime.error ?? "", /Unsupported image format/i);

  const spoofedPng = validateAnalyzeInput({
    imageBase64: Buffer.from("<script>alert(1)</script>").toString("base64"),
    imageMimeType: "image/png",
  });
  assert.equal(spoofedPng.valid, false);
  assert.match(spoofedPng.error ?? "", /valid PNG, JPG, or WebP/i);

  const validPng = validateAnalyzeInput({
    imageBase64: `data:image/png;base64,${VALID_PNG_BASE64}`,
    imageMimeType: "image/png",
  });
  assert.equal(validPng.valid, true);
  assert.equal(validPng.sanitizedImageBase64, VALID_PNG_BASE64);
  assert.equal(validPng.sanitizedImageMimeType, "image/png");
});

test("hasValidImageMagicBytes accepts PNG, JPEG, and WebP headers accurately", () => {
  assert.equal(hasValidImageMagicBytes(VALID_PNG_BASE64, "image/png"), true);
  assert.equal(hasValidImageMagicBytes(VALID_PNG_BASE64, "image/jpeg"), false);
  assert.equal(hasValidImageMagicBytes(VALID_JPEG_BASE64, "image/jpeg"), true);
  assert.equal(hasValidImageMagicBytes(VALID_WEBP_BASE64, "image/webp"), true);
});

test("extractEntitiesFromText extracts Indian phones, UPI IDs, URLs, and orgs as clean plain text", () => {
  const sample =
    "Call +91 98765 43210 immediately and pay ₹50,000 to rbi.verify@okaxis or click https://fake-rbi-portal.in/pay.\u0007 Do not email support@example.com.";
  const entities = extractEntitiesFromText(sample);

  assert.equal(entities.phoneNumbers.length, 1);
  assert.match(entities.phoneNumbers[0], /98765/);
  assert.deepEqual(entities.upiIds, ["rbi.verify@okaxis"]);
  assert.deepEqual(entities.urls, ["https://fake-rbi-portal.in/pay"]);
  assert.match(entities.impersonatedOrg, /RBI/i);
  assert.equal(sanitizePlainText("hello\u0000world"), "helloworld");
});

test("normalizeScamAnalysis rejects missing/invalid riskLevel and normalizes valid AI responses", () => {
  const invalid = normalizeScamAnalysis({
    riskLevel: "UNKNOWN_LEVEL",
    scamType: "Test",
  });
  assert.equal(invalid, null);

  const normalized = normalizeScamAnalysis(
    {
      riskLevel: "CRITICAL_SCAM",
      scamType: "Fake Police Video Call",
      confidenceScore: 145,
      tacticsDetected: [{ tactic: "Fear", evidence: "Arrest warrant threat" }],
      realityCheck: ["Police never conduct arrests on video calls."],
      whatToDoNow: ["Hang up immediately."],
      escapeScript: "I am disconnecting now.",
      familyAlertText: "Please call me back.",
      reasoningTrace: "Evaluated in 3 stages.",
    },
    "Pay to inspector@okicici via +91 98111 22233"
  );

  assert.ok(normalized);
  assert.equal(normalized.confidenceScore, 100);
  assert.equal(normalized.riskLevel, "CRITICAL_SCAM");
  assert.equal(normalized.verificationQuestions.length, 2);
  assert.deepEqual(normalized.extractedEntities.upiIds, ["inspector@okicici"]);
  assert.equal(normalized.extractedEntities.phoneNumbers.length, 1);
});

test("buildCybercrimeReportText formats a structured 1930 / cybercrime.gov.in report", () => {
  const analysis = normalizeScamAnalysis(
    {
      riskLevel: "CRITICAL_SCAM",
      scamType: "Bank KYC Freeze Phishing",
      confidenceScore: 96,
      tacticsDetected: [
        { tactic: "Artificial Urgency", evidence: "blocked in 2 hours" },
      ],
      realityCheck: ["Banks never ask for OTP via links."],
      whatToDoNow: ["Do not click."],
      escapeScript: "Goodbye.",
      familyAlertText: "Help check this SMS.",
      reasoningTrace: "Evaluated live.",
      extractedEntities: {
        phoneNumbers: ["9876543210"],
        upiIds: ["kyc.help@ybl"],
        urls: ["http://hdfc-kyc-verify-now.in"],
        impersonatedOrg: "HDFC Bank",
      },
    },
    "URGENT HDFC Bank KYC call 9876543210"
  );
  assert.ok(analysis);

  const report = buildCybercrimeReportText(
    analysis,
    "URGENT HDFC Bank KYC call 9876543210",
    new Date("2026-12-04T12:00:00Z")
  );

  assert.match(report, /1930 \/ CYBERCRIME\.GOV\.IN/);
  assert.match(report, /HDFC Bank/);
  assert.match(report, /9876543210/);
  assert.match(report, /kyc\.help@ybl/);
  assert.match(report, /http:\/\/hdfc-kyc-verify-now\.in/);
});

test("createRateLimiter enforces sliding window limit and recovers after window elapses", () => {
  const limiter = createRateLimiter({ windowMs: 10_000, maxRequests: 2 });
  const t0 = 1_000_000;

  const first = limiter.check("203.0.113.5", t0);
  assert.equal(first.allowed, true);
  assert.equal(first.remaining, 1);

  const second = limiter.check("203.0.113.5", t0 + 1000);
  assert.equal(second.allowed, true);
  assert.equal(second.remaining, 0);

  const blocked = limiter.check("203.0.113.5", t0 + 2000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 8);

  const recovered = limiter.check("203.0.113.5", t0 + 11_000);
  assert.equal(recovered.allowed, true);
});
