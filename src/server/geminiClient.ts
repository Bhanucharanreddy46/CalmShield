import { GoogleGenAI, Type } from "@google/genai";
import type { AnalyzeErrorResponse, ScamAnalysis } from "../types/scam";
import {
  ANTI_FRAUD_SYSTEM_INSTRUCTION,
  buildUserAnalysisPrompt,
  normalizeScamAnalysis,
} from "../lib/scamAnalyzer";

const GEMINI_MODELS = ["gemini-3.1-flash-lite", "gemini-4-hydrogen"] as const;
const REQUEST_TIMEOUT_MS = 16_000;
const MAX_TRANSIENT_RETRIES_PER_MODEL = 1;

export class GeminiAnalysisError extends Error {
  readonly statusCode: number;
  readonly code: NonNullable<AnalyzeErrorResponse["code"]>;
  readonly retryable: boolean;
  readonly retryAfterSeconds?: number;

  constructor(params: {
    message: string;
    statusCode: number;
    code: NonNullable<AnalyzeErrorResponse["code"]>;
    retryable: boolean;
    retryAfterSeconds?: number;
  }) {
    super(params.message);
    this.name = "GeminiAnalysisError";
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.retryable = params.retryable;
    this.retryAfterSeconds = params.retryAfterSeconds;
  }
}

const SCAM_ANALYSIS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    riskLevel: {
      type: Type.STRING,
      description:
        'Must be one of: "CRITICAL_SCAM", "HIGH_RISK", "SUSPICIOUS", or "LIKELY_SAFE".',
    },
    scamType: {
      type: Type.STRING,
      description:
        'Short plain-English classification, e.g. "Digital Arrest / Fake Law Enforcement".',
    },
    confidenceScore: {
      type: Type.INTEGER,
      description: "Confidence score from 0 to 100.",
    },
    tacticsDetected: {
      type: Type.ARRAY,
      description: "Psychological manipulation tactics detected in the input.",
      items: {
        type: Type.OBJECT,
        properties: {
          tactic: {
            type: Type.STRING,
            description:
              'Short name of tactic, e.g. "Artificial Urgency", "Secrecy & Isolation", "Fake Authority".',
          },
          evidence: {
            type: Type.STRING,
            description:
              "Exact quote or visual cue from the text or screenshot.",
          },
        },
        required: ["tactic", "evidence"],
      },
    },
    realityCheck: {
      type: Type.ARRAY,
      description:
        "3 short, calm, plain-English truth bullets dismantling the scam hook.",
      items: { type: Type.STRING },
    },
    whatToDoNow: {
      type: Type.ARRAY,
      description:
        "3 immediate, concrete physical steps the person should take right now.",
      items: { type: Type.STRING },
    },
    escapeScript: {
      type: Type.STRING,
      description:
        "Exact 1-2 sentence firm, calm script the person can read aloud before hanging up.",
    },
    familyAlertText: {
      type: Type.STRING,
      description:
        "Pre-written calm message ready to send to a trusted family member asking them to call back.",
    },
    reasoningTrace: {
      type: Type.STRING,
      description:
        "Brief 2-3 sentence summary of how Stage 1 (Hook Extraction), Stage 2 (Institutional Reality Check), and Stage 3 (De-escalation) evaluated the input.",
    },
    verificationQuestions: {
      type: Type.ARRAY,
      description:
        "2 short personal trick questions an AI voice clone would not know to verify a relative's voice.",
      items: { type: Type.STRING },
    },
    extractedEntities: {
      type: Type.OBJECT,
      description:
        "Incident details extracted for India Cybercrime Helpline 1930 reporting.",
      properties: {
        phoneNumbers: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Phone numbers found in the text or screenshot.",
        },
        upiIds: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "UPI IDs found in the text or screenshot.",
        },
        urls: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            "Suspicious URLs or domains found in the text or screenshot.",
        },
        impersonatedOrg: {
          type: Type.STRING,
          description:
            "Organization or government agency being impersonated, if any.",
        },
      },
      required: ["phoneNumbers", "upiIds", "urls", "impersonatedOrg"],
    },
  },
  required: [
    "riskLevel",
    "scamType",
    "confidenceScore",
    "tacticsDetected",
    "realityCheck",
    "whatToDoNow",
    "escapeScript",
    "familyAlertText",
    "reasoningTrace",
    "verificationQuestions",
    "extractedEntities",
  ],
};

function getUsableApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === "MY_GEMINI_API_KEY") {
    return null;
  }
  return key;
}

function getErrorStatusCode(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const candidate =
    (error as { status?: unknown; statusCode?: unknown; code?: unknown })
      .status ??
    (error as { statusCode?: unknown }).statusCode ??
    (error as { code?: unknown }).code;
  const numeric = Number(candidate);
  return Number.isFinite(numeric) && numeric >= 100 && numeric <= 599
    ? numeric
    : null;
}

function mapUpstreamError(error: unknown): GeminiAnalysisError {
  if (error instanceof GeminiAnalysisError) {
    return error;
  }

  const rawMessage = error instanceof Error ? error.message : String(error);
  const status = getErrorStatusCode(error);

  if (
    rawMessage.includes("RESOURCE_EXHAUSTED") ||
    status === 429 ||
    /rate.?limit|quota/i.test(rawMessage)
  ) {
    return new GeminiAnalysisError({
      message:
        "CalmShield is busy right now. Please wait a few seconds and tap Retry — remember, do not pay money or share any OTP while waiting.",
      statusCode: 429,
      code: "RATE_LIMITED",
      retryable: true,
      retryAfterSeconds: 10,
    });
  }

  if (
    rawMessage.includes("API_KEY_INVALID") ||
    rawMessage.includes("PERMISSION_DENIED") ||
    status === 401 ||
    status === 403
  ) {
    return new GeminiAnalysisError({
      message:
        "The live scam-check service could not authenticate with its AI provider. Please try again shortly or call 1930 if you need urgent help.",
      statusCode: 503,
      code: "SERVICE_UNCONFIGURED",
      retryable: false,
    });
  }

  if (rawMessage === "ANALYSIS_TIMEOUT" || /timeout|aborted/i.test(rawMessage)) {
    return new GeminiAnalysisError({
      message:
        "The check took longer than expected. Your message is still here — please tap Retry.",
      statusCode: 504,
      code: "UPSTREAM_TIMEOUT",
      retryable: true,
    });
  }

  return new GeminiAnalysisError({
    message:
      "We could not complete the live check right now. Your text and screenshot are still saved here — please tap Retry, and never share an OTP or pay under pressure.",
    statusCode: 502,
    code: "UPSTREAM_ERROR",
    retryable: true,
  });
}

function isTransientError(error: unknown): boolean {
  const status = getErrorStatusCode(error);
  if (status === 400 || status === 401 || status === 403 || status === 429) {
    return false;
  }
  const msg = error instanceof Error ? error.message : String(error);
  if (
    msg.includes("API_KEY_INVALID") ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes("RESOURCE_EXHAUSTED")
  ) {
    return false;
  }
  return true;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("ANALYSIS_TIMEOUT")), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function analyzeWithGemini(params: {
  text: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<ScamAnalysis> {
  const { text, imageBase64, imageMimeType } = params;
  const hasImage = Boolean(imageBase64 && imageMimeType);
  const apiKey = getUsableApiKey();

  if (!apiKey) {
    throw new GeminiAnalysisError({
      message:
        "Live AI analysis is not configured on this server (missing GEMINI_API_KEY). While this is being set up, do not transfer money or share an OTP, and call 1930 for official assistance.",
      statusCode: 503,
      code: "SERVICE_UNCONFIGURED",
      retryable: false,
    });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (hasImage && imageBase64 && imageMimeType) {
    parts.push({
      inlineData: {
        mimeType: imageMimeType,
        data: imageBase64,
      },
    });
  }

  parts.push({
    text: buildUserAnalysisPrompt(text, hasImage),
  });

  let lastError: unknown = null;

  for (const model of GEMINI_MODELS) {
    for (
      let attempt = 0;
      attempt <= MAX_TRANSIENT_RETRIES_PER_MODEL;
      attempt += 1
    ) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: { parts },
            config: {
              systemInstruction: ANTI_FRAUD_SYSTEM_INSTRUCTION,
              responseMimeType: "application/json",
              responseSchema: SCAM_ANALYSIS_SCHEMA,
            },
          }),
          REQUEST_TIMEOUT_MS
        );

        const rawText = (response.text ?? "").trim();
        if (!rawText) {
          throw new GeminiAnalysisError({
            message:
              "The live check returned an empty response. Please tap Retry to try again.",
            statusCode: 502,
            code: "UPSTREAM_ERROR",
            retryable: true,
          });
        }

        let parsed: unknown;
        try {
          parsed = JSON.parse(rawText);
        } catch {
          throw new GeminiAnalysisError({
            message:
              "The live check returned an unreadable format. Please tap Retry to try again.",
            statusCode: 502,
            code: "UPSTREAM_ERROR",
            retryable: true,
          });
        }

        const normalized = normalizeScamAnalysis(parsed, text);
        if (!normalized) {
          throw new GeminiAnalysisError({
            message:
              "The live check could not classify this message cleanly. Please tap Retry.",
            statusCode: 502,
            code: "UPSTREAM_ERROR",
            retryable: true,
          });
        }

        return normalized;
      } catch (error) {
        lastError = error;
        const status = getErrorStatusCode(error);
        // Stop immediately on auth/client/quota errors that won't be resolved by failover
        if (status === 400 || status === 401 || status === 403 || status === 429) {
          throw mapUpstreamError(error);
        }
        // On 503 high-demand spike or 404 model unavailability, fail over to next active live model immediately
        if (status === 503 || status === 404) {
          break;
        }
        if (attempt < MAX_TRANSIENT_RETRIES_PER_MODEL && isTransientError(error)) {
          const backoffMs = 500 + Math.floor(Math.random() * 250);
          await sleep(backoffMs);
          continue;
        }
        break;
      }
    }
  }

  throw mapUpstreamError(lastError);
}
