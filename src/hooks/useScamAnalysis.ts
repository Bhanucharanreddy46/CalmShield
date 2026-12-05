import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AnalyzeErrorResponse,
  AnalyzeRequestPayload,
  ScamAnalysis,
} from "../types/scam";

export interface AnalysisErrorState {
  message: string;
  retryable: boolean;
  code?: AnalyzeErrorResponse["code"];
}

export function useScamAnalysis() {
  const [analysis, setAnalysis] = useState<ScamAnalysis | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<AnalysisErrorState | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const lastPayloadRef = useRef<AnalyzeRequestPayload | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const runAnalyze = useCallback(
    async (
      payload: AnalyzeRequestPayload,
      onSuccess?: (result: ScamAnalysis) => void
    ) => {
      const trimmedText = (payload.text ?? "").trim();
      const hasImage = Boolean(payload.imageBase64 && payload.imageMimeType);

      if (!trimmedText && !hasImage) {
        setError({
          message:
            "Please paste or type what they are saying, upload a screenshot, or speak into the microphone first.",
          retryable: false,
          code: "INVALID_INPUT",
        });
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const normalizedPayload: AnalyzeRequestPayload = {
        text: trimmedText || undefined,
        imageBase64: hasImage ? payload.imageBase64 : undefined,
        imageMimeType: hasImage ? payload.imageMimeType : undefined,
      };
      lastPayloadRef.current = normalizedPayload;

      setError(null);
      setIsLoading(true);

      try {
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(normalizedPayload),
          signal: controller.signal,
        });

        let data: unknown = null;
        try {
          data = await response.json();
        } catch {
          data = null;
        }

        if (!response.ok) {
          const errPayload = (data ?? {}) as Partial<AnalyzeErrorResponse>;
          setError({
            message:
              typeof errPayload.error === "string" && errPayload.error.trim()
                ? errPayload.error
                : "Could not complete the live check right now. Your input is still here — please tap Retry.",
            retryable:
              typeof errPayload.retryable === "boolean"
                ? errPayload.retryable
                : response.status >= 500 || response.status === 429,
            code: errPayload.code,
          });
          return;
        }

        const result = data as ScamAnalysis;
        setAnalysis(result);
        onSuccess?.(result);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError({
          message:
            "Network connection was interrupted before the check finished. Your text and screenshot are still intact — please tap Retry, and do not pay or share any OTP while waiting.",
          retryable: true,
          code: "NETWORK_ERROR",
        });
      } finally {
        if (abortControllerRef.current === controller) {
          setIsLoading(false);
          abortControllerRef.current = null;
        }
      }
    },
    []
  );

  const retry = useCallback(
    (onSuccess?: (result: ScamAnalysis) => void) => {
      if (!lastPayloadRef.current || isLoading) return;
      runAnalyze(lastPayloadRef.current, onSuccess);
    },
    [isLoading, runAnalyze]
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const reset = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    lastPayloadRef.current = null;
    setAnalysis(null);
    setError(null);
    setIsLoading(false);
  }, []);

  return {
    analysis,
    isLoading,
    error,
    analyze: runAnalyze,
    retry,
    clearError,
    reset,
  };
}
