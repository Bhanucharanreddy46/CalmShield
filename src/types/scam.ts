export type RiskLevel =
  | "CRITICAL_SCAM"
  | "HIGH_RISK"
  | "SUSPICIOUS"
  | "LIKELY_SAFE";

export interface TacticDetected {
  tactic: string;
  evidence: string;
}

export interface ExtractedEntities {
  phoneNumbers: string[];
  upiIds: string[];
  urls: string[];
  impersonatedOrg: string;
}

export interface ScamAnalysis {
  riskLevel: RiskLevel;
  scamType: string;
  confidenceScore: number;
  tacticsDetected: TacticDetected[];
  realityCheck: string[];
  whatToDoNow: string[];
  escapeScript: string;
  familyAlertText: string;
  reasoningTrace: string;
  verificationQuestions: string[];
  extractedEntities: ExtractedEntities;
}

export interface AnalyzeRequestPayload {
  text?: string;
  imageBase64?: string;
  imageMimeType?: string;
}

export interface AnalyzeErrorResponse {
  error: string;
  code?:
    | "INVALID_INPUT"
    | "PAYLOAD_TOO_LARGE"
    | "RATE_LIMITED"
    | "SERVICE_UNCONFIGURED"
    | "UPSTREAM_TIMEOUT"
    | "UPSTREAM_ERROR"
    | "NETWORK_ERROR";
  retryable?: boolean;
  retryAfterSeconds?: number;
}
