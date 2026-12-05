import type { ScamAnalysis } from "../types/scam";

export type RecoveryStatus = "otp_shared" | "money_transferred" | "both";

export interface RecoveryNotes {
  bankName: string;
  amountSent: string;
  utrReference: string;
  extraNotes: string;
  acknowledgementId: string;
}

export interface TrustedContact {
  name: string;
  phone: string;
}

export interface PersistedRecoveryState {
  status: RecoveryStatus;
  completedStepIds: string[];
  notes: RecoveryNotes;
}

export const RECOVERY_STATE_STORAGE_KEY = "calmshield_recovery_checklist_v1";
export const TRUSTED_CONTACT_STORAGE_KEY = "calmshield_trusted_contact_v1";

export const EMPTY_RECOVERY_NOTES: RecoveryNotes = {
  bankName: "",
  amountSent: "",
  utrReference: "",
  extraNotes: "",
  acknowledgementId: "",
};

export const STATUS_LABELS: Record<RecoveryStatus, string> = {
  otp_shared: "OTP / PIN Shared",
  money_transferred: "Money Transferred",
  both: "Both / Not Sure",
};

export function sanitizePhoneForTel(rawPhone: string): string {
  const trimmed = rawPhone.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "").slice(0, 15);
  if (!digits) return "";
  return hasPlus ? `+${digits}` : digits;
}

export function sanitizePhoneForWhatsApp(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "").slice(0, 15);
  if (!digits) return "";
  // Default 10-digit Indian mobile numbers to country code 91 for wa.me links
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `91${digits}`;
  }
  return digits;
}

export function shouldShowOtpGuidance(status: RecoveryStatus): boolean {
  return status === "otp_shared" || status === "both";
}

export function shouldShowTransferGuidance(status: RecoveryStatus): boolean {
  return status === "money_transferred" || status === "both";
}

export function buildRecoveryIncidentSummary(params: {
  status: RecoveryStatus;
  notes: RecoveryNotes;
  analysis: ScamAnalysis | null;
  rawInputText?: string;
  timestampDate?: Date;
}): string {
  const {
    status,
    notes,
    analysis,
    rawInputText,
    timestampDate = new Date(),
  } = params;

  const formattedDate = timestampDate.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const entities = analysis?.extractedEntities;
  const scamType = analysis?.scamType || "Suspected Scam / Unauthorized Transaction";
  const impersonatedOrg =
    entities?.impersonatedOrg && entities.impersonatedOrg !== "None identified"
      ? entities.impersonatedOrg
      : "Not specified";
  const phoneNumbers =
    entities?.phoneNumbers && entities.phoneNumbers.length > 0
      ? entities.phoneNumbers.join(", ")
      : "None captured yet (add caller number from call log)";
  const upiIds =
    entities?.upiIds && entities.upiIds.length > 0
      ? entities.upiIds.join(", ")
      : "None captured";
  const urls =
    entities?.urls && entities.urls.length > 0
      ? entities.urls.join(", ")
      : "None captured";

  const lines: string[] = [
    "CALMSHIELD FIRST-HOUR CYBERCRIME & BANK INCIDENT SUMMARY",
    `Prepared: ${formattedDate}`,
    `Situation Reported: ${STATUS_LABELS[status]}`,
    `Suspected Scam Type: ${scamType}`,
    `Impersonated Organization: ${impersonatedOrg}`,
    "",
    "TRANSACTION & BANK DETAILS",
    `Bank / UPI App: ${notes.bankName.trim() || "Not entered yet"}`,
    `Amount Involved: ${notes.amountSent.trim() || "Not entered yet"}`,
    `UTR / UPI Reference ID: ${notes.utrReference.trim() || "Not entered yet"}`,
    `1930 / Cybercrime Portal Acknowledgement ID: ${notes.acknowledgementId.trim() || "Pending filing"}`,
    "",
    "SUSPECT IDENTIFIERS",
    `Phone Number(s): ${phoneNumbers}`,
    `UPI ID(s): ${upiIds}`,
    `Suspicious URL(s): ${urls}`,
  ];

  if (notes.extraNotes.trim()) {
    lines.push("", `Additional Notes: ${notes.extraNotes.trim()}`);
  }

  const trimmedRaw = (rawInputText ?? "").trim().slice(0, 500);
  if (trimmedRaw) {
    lines.push("", `Original Message / Call Excerpt:\n"${trimmedRaw}"`);
  }

  lines.push(
    "",
    "Requested Action: Immediate fraud freeze / lien mark on outgoing funds and block on unauthorized access. Filing simultaneously via Helpline 1930 and cybercrime.gov.in."
  );

  return lines.join("\n");
}

export function buildRecoverySpeechText(status: RecoveryStatus): string {
  const step2Details: string[] = [
    "Open your banking or UPI app to block cards or UPI if you can safely do so, or call your bank's official 24 by 7 customer care or card-blocking helpline immediately.",
  ];
  if (shouldShowOtpGuidance(status)) {
    step2Details.push(
      "Because an OTP or PIN may have been shared, ask your bank to block digital and net banking access immediately and reset your login password, UPI PIN, and MPIN."
    );
  }
  if (shouldShowTransferGuidance(status)) {
    step2Details.push(
      "Because money was transferred, ask your bank for an immediate fraud freeze or lien mark on the outgoing transaction using your UTR or UPI Reference ID."
    );
  }

  return [
    "Stop further loss right now. Mistakes happen under pressure. Do not negotiate with the caller or send reversal fees. Follow these five steps in order.",
    "Step 1: End contact and block the scammer. Hang up the call, leave any screen-share or remote-control session, and do not pay any processing or refund fee to get money back.",
    `Step 2: Freeze your bank account, UPI, or card. ${step2Details.join(" ")}`,
    "Step 3: Save transaction and call proof. Do not delete chats or SMS alerts yet. Screenshot or write down the UTR reference number, exact amount, date and time, beneficiary bank or UPI ID, and phone numbers used.",
    "Step 4: Call 1930 and file on cybercrime.gov.in within the first hour. Keep the acknowledgement or complaint ID handy.",
    "Step 5: Follow up with your bank branch and a trusted relative. Share your cybercrime acknowledgement number with your bank, and let a trusted family member help you track calls and follow-ups calmly.",
  ].join(" ");
}
