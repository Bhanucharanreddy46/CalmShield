import { useCallback, useEffect, useRef, useState } from "react";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export type SpeechSupportStatus =
  | "supported"
  | "unsupported"
  | "insecure_context";

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function detectSupportStatus(): SpeechSupportStatus {
  if (typeof window === "undefined") return "unsupported";
  if (window.isSecureContext === false) return "insecure_context";
  return getSpeechRecognitionConstructor() ? "supported" : "unsupported";
}

interface UseSpeechRecognitionOptions {
  currentText: string;
  onTranscriptCommit: (combinedText: string) => void;
  onStartCallback?: () => void;
  lang?: string;
}

export function useSpeechRecognition({
  currentText,
  onTranscriptCommit,
  onStartCallback,
  lang = "en-IN",
}: UseSpeechRecognitionOptions) {
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const committedTextRef = useRef<string>(currentText);

  const [supportStatus, setSupportStatus] = useState<SpeechSupportStatus>(() =>
    detectSupportStatus()
  );
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);

  useEffect(() => {
    setSupportStatus(detectSupportStatus());
  }, []);

  useEffect(() => {
    if (!isListening) {
      committedTextRef.current = currentText;
    }
  }, [currentText, isListening]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore teardown stop errors
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimTranscript("");
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore unmount stop errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const startListening = useCallback(() => {
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setSupportStatus("insecure_context");
      setVoiceError(
        "Live microphone transcription requires a secure HTTPS connection. Please type or paste what they said instead."
      );
      return;
    }

    const SpeechCtor = getSpeechRecognitionConstructor();
    if (!SpeechCtor) {
      setSupportStatus("unsupported");
      setVoiceError(
        "Voice transcription is not available in this browser. Please type or paste what they said below."
      );
      return;
    }

    onStartCallback?.();
    setVoiceError(null);
    setPermissionDenied(false);
    committedTextRef.current = currentText.trim();

    try {
      const recognition = new SpeechCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = lang;

      recognition.onresult = (event) => {
        let finalChunk = "";
        let interimChunk = "";

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const spoken = result[0]?.transcript ?? "";
          if (result.isFinal) {
            finalChunk += spoken;
          } else {
            interimChunk += spoken;
          }
        }

        if (finalChunk.trim()) {
          const combined = [committedTextRef.current, finalChunk.trim()]
            .filter(Boolean)
            .join(" ");
          committedTextRef.current = combined;
          onTranscriptCommit(combined);
        }
        setInterimTranscript(interimChunk.trim());
      };

      recognition.onerror = (event) => {
        if (
          event.error === "not-allowed" ||
          event.error === "service-not-allowed"
        ) {
          setPermissionDenied(true);
          setVoiceError(
            "Microphone access was blocked. Allow microphone permission in your browser address bar, or type what they said in the box below."
          );
        } else if (event.error === "audio-capture") {
          setVoiceError(
            "No working microphone was detected on this device. You can type or paste what they said below."
          );
        } else if (event.error === "network") {
          setVoiceError(
            "Speech recognition lost network connection. You can tap to try again or type directly below."
          );
        } else if (event.error !== "no-speech" && event.error !== "aborted") {
          setVoiceError(
            "Could not hear clearly right now. Please tap again or type what they said below."
          );
        }
        setIsListening(false);
        setInterimTranscript("");
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setIsListening(false);
        setInterimTranscript("");
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setVoiceError(
        "Could not start the microphone right now. Please type or paste what they said below."
      );
      setIsListening(false);
    }
  }, [currentText, lang, onStartCallback, onTranscriptCommit]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  const clearInterim = useCallback(() => {
    setInterimTranscript("");
  }, []);

  const clearVoiceError = useCallback(() => {
    setVoiceError(null);
    setPermissionDenied(false);
  }, []);

  return {
    supportStatus,
    isListening,
    interimTranscript,
    voiceError,
    permissionDenied,
    startListening,
    stopListening,
    toggleListening,
    clearInterim,
    clearVoiceError,
  };
}
