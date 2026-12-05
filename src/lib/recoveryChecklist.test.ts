import test from "node:test";
import assert from "node:assert/strict";
import { normalizeScamAnalysis } from "./scamAnalyzer";
import {
  buildRecoveryIncidentSummary,
  buildRecoverySpeechText,
  EMPTY_RECOVERY_NOTES,
  sanitizePhoneForTel,
  sanitizePhoneForWhatsApp,
  shouldShowOtpGuidance,
  shouldShowTransferGuidance,
} from "./recoveryChecklist";

test("phone sanitizers strip unsafe characters and format Indian numbers for WhatsApp", () => {
  assert.equal(sanitizePhoneForTel("+91 98765-43210"), "+919876543210");
  assert.equal(sanitizePhoneForTel("javascript:alert(1)"), "1");
  assert.equal(sanitizePhoneForTel("98765 43210"), "9876543210");
  assert.equal(sanitizePhoneForWhatsApp("98765 43210"), "919876543210");
  assert.equal(sanitizePhoneForWhatsApp("+91 98765 43210"), "919876543210");
});

test("conditional guidance toggles filter OTP and transfer guidance accurately", () => {
  assert.equal(shouldShowOtpGuidance("otp_shared"), true);
  assert.equal(shouldShowTransferGuidance("otp_shared"), false);

  assert.equal(shouldShowOtpGuidance("money_transferred"), false);
  assert.equal(shouldShowTransferGuidance("money_transferred"), true);

  assert.equal(shouldShowOtpGuidance("both"), true);
  assert.equal(shouldShowTransferGuidance("both"), true);
});

test("buildRecoveryIncidentSummary merges extracted entities and local UTR/bank notes", () => {
  const sample =
    "URGENT: HDFC Bank KYC link http://hdfc-kyc-verify-now.in Call +91 98765 43210 or pay kyc.help@okaxis";
  const analysis = normalizeScamAnalysis(
    {
      riskLevel: "CRITICAL_SCAM",
      scamType: "Bank KYC Freeze Phishing",
      confidenceScore: 96,
      tacticsDetected: [{ tactic: "Urgency", evidence: "URGENT" }],
      realityCheck: ["Banks never ask for OTP over links."],
      whatToDoNow: ["Do not click."],
      escapeScript: "Goodbye.",
      familyAlertText: "Please help review.",
      reasoningTrace: "Evaluated live.",
    },
    sample
  );
  assert.ok(analysis);

  const summary = buildRecoveryIncidentSummary({
    status: "both",
    notes: {
      bankName: "HDFC Bank",
      amountSent: "₹25,000",
      utrReference: "433912345678",
      extraNotes: "Transferred via GPay at 10:15 AM",
      acknowledgementId: "NCRP-2026-998877",
    },
    analysis,
    rawInputText: sample,
    timestampDate: new Date("2026-12-04T12:00:00Z"),
  });

  assert.match(summary, /Both \/ Not Sure/);
  assert.match(summary, /HDFC Bank/);
  assert.match(summary, /₹25,000/);
  assert.match(summary, /433912345678/);
  assert.match(summary, /NCRP-2026-998877/);
  assert.match(summary, /kyc\.help@okaxis/);
  assert.match(summary, /http:\/\/hdfc-kyc-verify-now\.in/);
  assert.match(summary, /98765/);
});

test("buildRecoveryIncidentSummary works cleanly when no prior analysis exists", () => {
  const summary = buildRecoveryIncidentSummary({
    status: "money_transferred",
    notes: {
      ...EMPTY_RECOVERY_NOTES,
      bankName: "SBI",
      utrReference: "UTR998811",
    },
    analysis: null,
  });

  assert.match(summary, /Money Transferred/);
  assert.match(summary, /SBI/);
  assert.match(summary, /UTR998811/);
});

test("buildRecoverySpeechText reflects selected status guidance cleanly", () => {
  const otpSpeech = buildRecoverySpeechText("otp_shared");
  assert.match(otpSpeech, /Stop further loss right now/i);
  assert.match(otpSpeech, /UPI PIN, and MPIN/i);
  assert.doesNotMatch(otpSpeech, /lien mark/i);

  const transferSpeech = buildRecoverySpeechText("money_transferred");
  assert.match(transferSpeech, /lien mark/i);
  assert.doesNotMatch(transferSpeech, /UPI PIN, and MPIN/i);
});
