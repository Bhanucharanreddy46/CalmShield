import type {
  AnalyzeRequestPayload,
  ExtractedEntities,
  RiskLevel,
  ScamAnalysis,
  TacticDetected,
} from "../types/scam";

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export const MAX_TEXT_LENGTH = 6000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ValidationResult {
  valid: boolean;
  error?: string;
  sanitizedText: string;
  sanitizedImageBase64?: string;
  sanitizedImageMimeType?: string;
}

/**
 * Strip ASCII control characters (except standard whitespace) so extracted
 * entities and model strings always render cleanly as plain text.
 */
export function sanitizePlainText(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

function decodeLeadingBytes(base64: string, byteCount = 12): Uint8Array | null {
  const compact = base64.replace(/\s/g, "");
  if (!compact) return null;
  // Take enough base64 chars (multiple of 4) to cover requested leading bytes
  const charCount = Math.min(compact.length, Math.ceil(byteCount / 3) * 4);
  const slice = compact.slice(0, charCount);
  try {
    if (typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(slice, "base64"));
    }
    if (typeof atob === "function") {
      const bin = atob(slice);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes;
    }
    return null;
  } catch {
    return null;
  }
}

export function hasValidImageMagicBytes(base64: string, mimeType: string): boolean {
  const bytes = decodeLeadingBytes(base64, 12);
  if (!bytes || bytes.length < 4) return false;

  if (mimeType === "image/png") {
    // 89 50 4E 47 0D 0A 1A 0A
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  if (mimeType === "image/jpeg") {
    // FF D8 FF
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (mimeType === "image/webp") {
    // RIFF....WEBP
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }

  return false;
}

export function validateAnalyzeInput(
  payload: AnalyzeRequestPayload | null | undefined
): ValidationResult {
  if (!payload || typeof payload !== "object") {
    return {
      valid: false,
      error:
        "Please paste or type a message, upload a screenshot, or speak what the caller is saying.",
      sanitizedText: "",
    };
  }

  const rawText =
    typeof payload.text === "string" ? sanitizePlainText(payload.text) : "";
  if (rawText.length > MAX_TEXT_LENGTH) {
    return {
      valid: false,
      error: `Message is too long. Please keep it under ${MAX_TEXT_LENGTH} characters.`,
      sanitizedText: "",
    };
  }

  const hasImage =
    typeof payload.imageBase64 === "string" &&
    payload.imageBase64.trim().length > 0;

  if (!rawText && !hasImage) {
    return {
      valid: false,
      error:
        "Please type or paste what they are saying, speak into the mic, or upload a screenshot first.",
      sanitizedText: "",
    };
  }

  if (hasImage) {
    const mimeType =
      typeof payload.imageMimeType === "string"
        ? payload.imageMimeType.trim().toLowerCase()
        : "";
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      return {
        valid: false,
        error:
          "Unsupported image format. Please upload a PNG, JPG, or WebP screenshot.",
        sanitizedText: "",
      };
    }

    const cleanedBase64 = payload
      .imageBase64!.replace(/^data:[^;]+;base64,/, "")
      .replace(/\s/g, "");
    if (!cleanedBase64 || !/^[A-Za-z0-9+/=]+$/.test(cleanedBase64)) {
      return {
        valid: false,
        error:
          "The uploaded screenshot could not be read. Please select the image again.",
        sanitizedText: "",
      };
    }

    const estimatedBytes = Math.ceil((cleanedBase64.length * 3) / 4);
    if (estimatedBytes > MAX_IMAGE_BYTES) {
      return {
        valid: false,
        error:
          "Screenshot is larger than 5 MB. Please upload a smaller image.",
        sanitizedText: "",
      };
    }

    if (!hasValidImageMagicBytes(cleanedBase64, mimeType)) {
      return {
        valid: false,
        error:
          "The selected file does not appear to be a valid PNG, JPG, or WebP image.",
        sanitizedText: "",
      };
    }

    return {
      valid: true,
      sanitizedText: rawText,
      sanitizedImageBase64: cleanedBase64,
      sanitizedImageMimeType: mimeType,
    };
  }

  return {
    valid: true,
    sanitizedText: rawText,
  };
}

export const ANTI_FRAUD_SYSTEM_INSTRUCTION = `You are CalmShield, an Anti-Fraud Psychological De-escalator protecting people in India (especially elderly parents, first-time smartphone users, students, and job seekers) at "The Hook" — the panicked moment a scammer is pressuring them over a phone call, video call, WhatsApp chat, or SMS.

Use a strict 3-stage reasoning chain internally before producing your JSON response:
Stage 1 — Hook & Manipulation Extraction:
Identify psychological manipulation tactics in the text and/or uploaded screenshot: artificial urgency/countdowns, secrecy & isolation ("do not tell anyone", "stay on the video call"), impersonated authority (CBI, Mumbai/Delhi Police, ED, TRAI, RBI, Customs, Narcotics, FedEx, bank officials), fear/shame threats (Digital Arrest, money laundering, seized drugs, frozen accounts), suspicious unofficial links, or demands for money/OTP/UPI/remote-access apps. Extract exact short quotes or visual cues as evidence.
Also extract concrete incident entities into extractedEntities:
- phoneNumbers: any phone numbers mentioned or shown (array of strings, empty if none)
- upiIds: any UPI IDs like name@bank or number@upi (array of strings, empty if none)
- urls: any links or domains mentioned or shown (array of strings, empty if none)
- impersonatedOrg: the organization or agency being impersonated (e.g., "Mumbai Cyber Crime / CBI / RBI", "HDFC Bank", "FedEx / Delhi Customs", or "None identified" if benign)

Stage 2 — Institutional Reality Verification:
Cross-check the claims against real Indian legal and banking reality:
- There is NO such legal concept as "Digital Arrest" in India. Police, CBI, ED, and Courts NEVER arrest or interrogate people on Skype, WhatsApp, or Zoom, and NEVER ask for "RBI verification transfers" or "refundable security deposits".
- Banks and RBI NEVER ask for OTPs, PINs, CVVs, or KYC updates through random HTTP/shortened links or threatening SMS deadlines.
- Courier companies (FedEx/DHL/BlueDart) and Customs NEVER connect you directly to a "Narcotics Officer" by pressing 1 or demand money to cancel an arrest.
- If the message is genuinely benign (a normal family message, ordinary non-urgent reminder without payment/OTP/link/threat hooks), classify it honestly as LIKELY_SAFE.

Stage 3 — Calm De-escalation & Safe Exit Coaching:
Write in warm, steady, plain English that a stressed senior citizen can read in 5 seconds.
- realityCheck: Exactly 3 short, calm, plain-English truth bullets dismantling the specific hook in the user's input.
- whatToDoNow: Exactly 3 concrete, immediate physical steps tailored to the user's situation.
- escapeScript: 1 to 2 firm, calm sentences the person can read aloud before hanging up.
- familyAlertText: A calm, pre-written message ready to send to a trusted family member explaining what happened and asking them to call back.
- verificationQuestions: Exactly 2 short, context-aware personal trick questions a user can ask if someone claims to be a relative or uses an AI voice clone — questions an AI clone cannot guess from public profiles.
- reasoningTrace: A concise 2-3 sentence summary explaining how Stage 1 (Hook Extraction), Stage 2 (Institutional Reality Check), and Stage 3 (De-escalation Plan) evaluated the actual input.

Return STRICT JSON matching the requested schema with no markdown fences or extra commentary.`;

export function buildUserAnalysisPrompt(
  text: string,
  hasImage: boolean
): string {
  const sections: string[] = [];
  if (hasImage) {
    sections.push(
      "An uploaded screenshot (such as a WhatsApp chat, fake warrant/notice, or SMS) is attached. Carefully inspect all text, sender cues, logos, URLs, timestamps, and visual red flags in the image."
    );
  }
  if (text) {
    sections.push(`User-provided text / call transcript:\n"""\n${text}\n"""`);
  }
  sections.push(
    "Analyze this real user submission using the 3-stage Anti-Fraud Psychological De-escalator pipeline and output the strict JSON ScamAnalysis object."
  );
  return sections.join("\n\n");
}

const VALID_RISK_LEVELS = new Set<RiskLevel>([
  "CRITICAL_SCAM",
  "HIGH_RISK",
  "SUSPICIOUS",
  "LIKELY_SAFE",
]);

function normalizeStringArray(
  input: unknown,
  fallback: string[],
  limit = 3
): string[] {
  if (!Array.isArray(input)) return fallback;
  const cleaned = input
    .filter((item): item is string => typeof item === "string")
    .map((item) => sanitizePlainText(item))
    .filter((item) => item.length > 0);
  if (cleaned.length === 0) return fallback;
  return cleaned.slice(0, limit);
}

const DEFAULT_VERIFICATION_QUESTIONS = [
  "What did we eat together the last time we met in person?",
  "What is the name of our old neighborhood street or a family pet only we know?",
];

function dedupeStrings(values: string[], limit = 6): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const cleaned = sanitizePlainText(v);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
      if (out.length >= limit) break;
    }
  }
  return out;
}

const KNOWN_ORG_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /\bmumbai cyber crime\b/i, label: "Mumbai Cyber Crime" },
  { regex: /\bdelhi cyber crime\b/i, label: "Delhi Cyber Crime" },
  {
    regex: /\bcbi\b|central bureau of investigation/i,
    label: "CBI (Central Bureau of Investigation)",
  },
  { regex: /\brbi\b|reserve bank/i, label: "RBI (Reserve Bank of India)" },
  { regex: /\btrai\b/i, label: "TRAI" },
  {
    regex: /\benforcement directorate\b|\bed officer\b/i,
    label: "Enforcement Directorate (ED)",
  },
  { regex: /\bsupreme court\b/i, label: "Supreme Court of India" },
  { regex: /\bhdfc\b/i, label: "HDFC Bank" },
  { regex: /\bsbi\b|state bank of india/i, label: "State Bank of India (SBI)" },
  { regex: /\bicici\b/i, label: "ICICI Bank" },
  { regex: /\baxis bank\b/i, label: "Axis Bank" },
  { regex: /\bkotak\b/i, label: "Kotak Mahindra Bank" },
  { regex: /\bfedex\b/i, label: "FedEx Security" },
  { regex: /\bdhl\b/i, label: "DHL" },
  { regex: /\bbluedart\b|\bblue dart\b/i, label: "Blue Dart" },
  { regex: /\bdelhi customs\b/i, label: "Delhi Customs" },
  { regex: /\bmumbai customs\b/i, label: "Mumbai Customs" },
  { regex: /\bcustoms\b/i, label: "Indian Customs" },
  { regex: /\bnarcotics\b|\bncb\b/i, label: "Narcotics Control Bureau" },
  { regex: /\bpolice\b|\binspector\b/i, label: "Police / Law Enforcement" },
];

export function extractEntitiesFromText(text: string): ExtractedEntities {
  const cleanedText = sanitizePlainText(text);
  if (!cleanedText) {
    return {
      phoneNumbers: [],
      upiIds: [],
      urls: [],
      impersonatedOrg: "None identified",
    };
  }

  // Extract URLs (http/https or www.) strictly as plain text strings
  const urlMatches =
    cleanedText.match(/https?:\/\/[^\s"'<>)]+|www\.[^\s"'<>)]+/gi) ?? [];
  const urls = dedupeStrings(
    urlMatches.map((u) => u.replace(/[.,;!?]+$/, ""))
  );

  // Extract UPI IDs (handle@psp without dot-TLD after @, preventing standard emails)
  const upiMatches =
    cleanedText.match(
      /\b[a-zA-Z0-9._-]{2,64}@[a-zA-Z][a-zA-Z0-9]{1,24}\b(?!\.)/g
    ) ?? [];
  const upiIds = dedupeStrings(upiMatches);

  // Extract phone numbers (Indian 10-digit mobiles starting 6-9, with optional +91, or international +XX)
  const phoneCandidates =
    cleanedText.match(
      /(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b|\+\d{1,3}[\s-]?\d{3,5}[\s-]?\d{4,6}\b/g
    ) ?? [];
  const phoneNumbers = dedupeStrings(
    phoneCandidates.filter((candidate) => {
      const digits = candidate.replace(/\D/g, "");
      return digits.length >= 10 && digits.length <= 13;
    })
  );

  // Detect impersonated organizations (combine up to 3 primary matches cleanly)
  const matchedOrgs: string[] = [];
  for (const entry of KNOWN_ORG_PATTERNS) {
    if (entry.regex.test(cleanedText)) {
      if (
        entry.label === "Indian Customs" &&
        matchedOrgs.some((o) => o.includes("Customs"))
      ) {
        continue;
      }
      if (
        entry.label === "Police / Law Enforcement" &&
        matchedOrgs.some((o) => o.includes("Cyber Crime") || o.includes("CBI"))
      ) {
        continue;
      }
      matchedOrgs.push(entry.label);
      if (matchedOrgs.length >= 3) break;
    }
  }

  return {
    phoneNumbers,
    upiIds,
    urls,
    impersonatedOrg:
      matchedOrgs.length > 0 ? matchedOrgs.join(" / ") : "None identified",
  };
}

function normalizeExtractedEntities(
  raw: unknown,
  sourceText?: string
): ExtractedEntities {
  const fromText = extractEntitiesFromText(sourceText ?? "");
  if (!raw || typeof raw !== "object") {
    return fromText;
  }

  const obj = raw as Record<string, unknown>;
  const rawPhones = Array.isArray(obj.phoneNumbers)
    ? obj.phoneNumbers.filter((x): x is string => typeof x === "string")
    : [];
  const rawUpi = Array.isArray(obj.upiIds)
    ? obj.upiIds.filter((x): x is string => typeof x === "string")
    : [];
  const rawUrls = Array.isArray(obj.urls)
    ? obj.urls.filter((x): x is string => typeof x === "string")
    : [];
  const rawOrg =
    typeof obj.impersonatedOrg === "string"
      ? sanitizePlainText(obj.impersonatedOrg)
      : "";

  const impersonatedOrg =
    rawOrg &&
    rawOrg.toLowerCase() !== "none" &&
    rawOrg.toLowerCase() !== "unknown"
      ? rawOrg
      : fromText.impersonatedOrg;

  return {
    phoneNumbers: dedupeStrings([...rawPhones, ...fromText.phoneNumbers]),
    upiIds: dedupeStrings([...rawUpi, ...fromText.upiIds]),
    urls: dedupeStrings([...rawUrls, ...fromText.urls]),
    impersonatedOrg,
  };
}

export function buildCybercrimeReportText(
  analysis: ScamAnalysis,
  rawInputText?: string,
  timestampDate: Date = new Date()
): string {
  const isoDate = timestampDate.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const entities = analysis.extractedEntities;
  const phones =
    entities.phoneNumbers.length > 0
      ? entities.phoneNumbers.join(", ")
      : "Not provided in message (add caller number from call log)";
  const upis =
    entities.upiIds.length > 0 ? entities.upiIds.join(", ") : "None detected";
  const urls =
    entities.urls.length > 0 ? entities.urls.join(", ") : "None detected";
  const tactics =
    analysis.tacticsDetected.length > 0
      ? analysis.tacticsDetected.map((t) => t.tactic).join("; ")
      : "No scam tactics confirmed";

  const trimmedExcerpt = sanitizePlainText(rawInputText ?? "").slice(0, 600);

  return [
    "INDIA CYBERCRIME INCIDENT SUMMARY (FOR 1930 / CYBERCRIME.GOV.IN)",
    `Prepared: ${isoDate}`,
    `Suspected Category: ${analysis.scamType} (${analysis.riskLevel.replace(/_/g, " ")})`,
    `Impersonated Organization: ${entities.impersonatedOrg || "None identified"}`,
    `Suspect Phone Number(s): ${phones}`,
    `Suspect UPI ID(s): ${upis}`,
    `Suspicious Link(s) / URL(s): ${urls}`,
    `Manipulation Tactics Observed: ${tactics}`,
    trimmedExcerpt
      ? `Incident Message / Call Details:\n"${trimmedExcerpt}"`
      : "Incident Message / Call Details: Screenshot attached by reporter.",
    "Action Taken: Did not transfer money or share OTP; reporting promptly via 1930 / cybercrime.gov.in.",
  ].join("\n");
}

export function normalizeScamAnalysis(
  raw: unknown,
  sourceText?: string
): ScamAnalysis | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const riskLevelCandidate =
    typeof obj.riskLevel === "string"
      ? sanitizePlainText(obj.riskLevel).toUpperCase()
      : "";
  if (!VALID_RISK_LEVELS.has(riskLevelCandidate as RiskLevel)) {
    return null;
  }
  const riskLevel = riskLevelCandidate as RiskLevel;

  const scamType =
    typeof obj.scamType === "string" && sanitizePlainText(obj.scamType).length > 0
      ? sanitizePlainText(obj.scamType)
      : "Unverified Pressure Message";

  const rawScore = Number(obj.confidenceScore);
  const confidenceScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(100, Math.round(rawScore)))
    : riskLevel === "CRITICAL_SCAM"
      ? 95
      : riskLevel === "HIGH_RISK"
        ? 85
        : riskLevel === "SUSPICIOUS"
          ? 70
          : 82;

  const tacticsDetected: TacticDetected[] = Array.isArray(obj.tacticsDetected)
    ? obj.tacticsDetected
        .filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) && typeof item === "object"
        )
        .map((item) => ({
          tactic:
            typeof item.tactic === "string" && sanitizePlainText(item.tactic)
              ? sanitizePlainText(item.tactic)
              : "Psychological Pressure",
          evidence:
            typeof item.evidence === "string" && sanitizePlainText(item.evidence)
              ? sanitizePlainText(item.evidence)
              : "Detected high-pressure language in the submission.",
        }))
        .slice(0, 6)
    : [];

  const realityCheck = normalizeStringArray(obj.realityCheck, [
    "Real government agencies and banks never force instant payments or OTP sharing under threats.",
    "Taking a pause to verify with family or an official helpline never gets you into legal trouble.",
    "Scammers rely on fear and secrecy so you act before checking the facts.",
  ]);

  const whatToDoNow = normalizeStringArray(obj.whatToDoNow, [
    "Hang up the call or stop replying to the message right now.",
    "Do not transfer money, click any links, or share OTPs or Aadhaar details.",
    "Call a trusted family member, and report the number to 1930 or cybercrime.gov.in.",
  ]);

  const escapeScript =
    typeof obj.escapeScript === "string" &&
    sanitizePlainText(obj.escapeScript).length > 0
      ? sanitizePlainText(obj.escapeScript)
      : "I do not verify legal or banking matters over phone or video calls. I am disconnecting now and will contact the official helpline myself.";

  const familyAlertText =
    typeof obj.familyAlertText === "string" &&
    sanitizePlainText(obj.familyAlertText).length > 0
      ? sanitizePlainText(obj.familyAlertText)
      : "Hi, I just received a stressful call or message pressuring me to act urgently. I paused and did not pay or share anything. Could you please call me when free so we can review it together?";

  const reasoningTrace =
    typeof obj.reasoningTrace === "string" &&
    sanitizePlainText(obj.reasoningTrace).length > 0
      ? sanitizePlainText(obj.reasoningTrace)
      : "Evaluated urgency, secrecy, impersonated authority, and payment cues against official Indian legal and banking protocols.";

  const verificationQuestions = normalizeStringArray(
    obj.verificationQuestions,
    DEFAULT_VERIFICATION_QUESTIONS,
    2
  );

  const extractedEntities = normalizeExtractedEntities(
    obj.extractedEntities,
    sourceText
  );

  return {
    riskLevel,
    scamType,
    confidenceScore,
    tacticsDetected,
    realityCheck,
    whatToDoNow,
    escapeScript,
    familyAlertText,
    reasoningTrace,
    verificationQuestions,
    extractedEntities,
  };
}
