import {
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import {
  AlertCircle,
  ArrowRight,
  ClipboardPaste,
  ImagePlus,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  MAX_TEXT_LENGTH,
} from "../lib/scamAnalyzer";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
import type { AnalysisErrorState } from "../hooks/useScamAnalysis";

export type InputTab = "text" | "screenshot" | "voice";

export interface UploadedImageState {
  base64: string;
  mimeType: string;
  previewUrl: string;
  fileName: string;
  sizeBytes: number;
}

interface PanicInputPanelProps {
  text: string;
  onTextChange: (value: string) => void;
  image: UploadedImageState | null;
  onImageChange: (img: UploadedImageState | null) => void;
  activeTab: InputTab;
  onTabChange: (tab: InputTab) => void;
  onAnalyze: () => void;
  onRetry: () => void;
  isLoading: boolean;
  error: AnalysisErrorState | null;
  onClearError: () => void;
  onOpenRecovery: () => void;
}

const TAB_ORDER: InputTab[] = ["text", "screenshot", "voice"];

function formatMimeLabel(mimeType: string): string {
  if (mimeType === "image/png") return "PNG";
  if (mimeType === "image/jpeg") return "JPG";
  if (mimeType === "image/webp") return "WebP";
  return "Image";
}

export function PanicInputPanel({
  text,
  onTextChange,
  image,
  onImageChange,
  activeTab,
  onTabChange,
  onAnalyze,
  onRetry,
  isLoading,
  error,
  onClearError,
  onOpenRecovery,
}: PanicInputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const tabRefs = useRef<Record<InputTab, HTMLButtonElement | null>>({
    text: null,
    screenshot: null,
    voice: null,
  });

  const [isDragging, setIsDragging] = useState(false);
  const [localUploadError, setLocalUploadError] = useState<string | null>(null);
  const [pasteHint, setPasteHint] = useState<string | null>(null);

  const {
    supportStatus,
    isListening,
    interimTranscript,
    voiceError,
    permissionDenied,
    stopListening,
    toggleListening,
    clearInterim,
    clearVoiceError,
  } = useSpeechRecognition({
    currentText: text,
    onTranscriptCommit: (combined) => onTextChange(combined),
    onStartCallback: () => {
      onClearError();
      setLocalUploadError(null);
    },
  });

  const processFile = (file: File) => {
    setLocalUploadError(null);
    onClearError();

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
      setLocalUploadError(
        "Unsupported file format. Please choose a PNG, JPG, or WebP screenshot."
      );
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setLocalUploadError(
        "That screenshot is larger than 5 MB. Please choose a smaller image."
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const base64 = dataUrl.replace(/^data:[^;]+;base64,/, "");
      if (!base64) {
        setLocalUploadError(
          "Could not read that image. Please try selecting another screenshot."
        );
        return;
      }
      onImageChange({
        base64,
        mimeType: file.type.toLowerCase(),
        previewUrl: dataUrl,
        fileName: file.name || "pasted-screenshot.png",
        sizeBytes: file.size,
      });
    };
    reader.onerror = () => {
      setLocalUploadError("Could not read that image. Please try again.");
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      processFile(file);
    }
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isLoading) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handlePasteEvent = (event: ClipboardEvent<HTMLElement>) => {
    if (isLoading) return;
    const items = event.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          processFile(file);
          onTabChange("screenshot");
          break;
        }
      }
    }
  };

  const handleOneTapPaste = async () => {
    if (isLoading) return;
    setPasteHint(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard ||
      typeof navigator.clipboard.readText !== "function"
    ) {
      textareaRef.current?.focus();
      setPasteHint("Tap inside the box and choose Paste (or press Ctrl+V).");
      return;
    }

    try {
      const clipText = (await navigator.clipboard.readText()).trim();
      if (!clipText) {
        setPasteHint("Your clipboard is empty right now.");
        return;
      }
      onTextChange(clipText.slice(0, MAX_TEXT_LENGTH));
      onClearError();
    } catch {
      textareaRef.current?.focus();
      setPasteHint("Tap inside the box and choose Paste (or press Ctrl+V).");
    }
  };

  const handleTabSwitch = (tab: InputTab) => {
    if (isLoading) return;
    if (isListening && tab !== "voice") {
      stopListening();
    }
    setPasteHint(null);
    onTabChange(tab);
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    current: InputTab
  ) => {
    const index = TAB_ORDER.indexOf(current);
    let nextTab: InputTab | null = null;
    if (event.key === "ArrowRight") {
      nextTab = TAB_ORDER[(index + 1) % TAB_ORDER.length];
    } else if (event.key === "ArrowLeft") {
      nextTab = TAB_ORDER[(index - 1 + TAB_ORDER.length) % TAB_ORDER.length];
    } else if (event.key === "Home") {
      nextTab = TAB_ORDER[0];
    } else if (event.key === "End") {
      nextTab = TAB_ORDER[TAB_ORDER.length - 1];
    }

    if (nextTab) {
      event.preventDefault();
      handleTabSwitch(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  const hasSubmittableInput = text.trim().length > 0 || Boolean(image);
  const activeErrorMessage = localUploadError || error?.message || null;
  const showRetryAction = !localUploadError && Boolean(error?.retryable);

  return (
    <section
      aria-label="Check a suspicious call, message, or screenshot"
      aria-busy={isLoading}
      onPaste={handlePasteEvent}
      className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-7 flex flex-col gap-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_34px_-14px_rgba(15,23,42,0.1)]"
    >
      {/* Clean Workspace Header */}
      <div className="space-y-1">
        <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
          Share what happened for a live safety check
        </h2>
        <p className="text-base text-slate-600 leading-relaxed">
          Paste a message, upload a screenshot, or speak aloud. Private, free,
          and instant.
        </p>
      </div>

      {/* 3-Way Input Mode Tabs */}
      <div className="flex flex-col gap-4">
        <div
          role="tablist"
          aria-label="Choose how to share what happened"
          className="grid grid-cols-3 gap-1 p-1.5 bg-slate-100/95 border border-slate-200/70 rounded-xl"
        >
          <button
            ref={(el) => {
              tabRefs.current.text = el;
            }}
            type="button"
            role="tab"
            id="tab-text"
            tabIndex={activeTab === "text" ? 0 : -1}
            aria-selected={activeTab === "text"}
            aria-controls="panel-text"
            disabled={isLoading}
            onClick={() => handleTabSwitch("text")}
            onKeyDown={(e) => handleTabKeyDown(e, "text")}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-2.5 min-h-[46px] rounded-lg text-[13px] sm:text-[15px] font-semibold transition-all whitespace-nowrap disabled:opacity-60 ${
              activeTab === "text"
                ? "bg-white text-slate-950 shadow-[0_1px_3px_rgba(15,23,42,0.1)]"
                : "text-slate-600 hover:text-slate-950"
            }`}
          >
            <MessageSquareText
              className={`w-4 h-4 shrink-0 ${activeTab === "text" ? "text-teal-700" : ""}`}
              aria-hidden="true"
            />
            <span className="sm:hidden">Paste/Type</span>
            <span className="hidden sm:inline">Paste or Type</span>
          </button>

          <button
            ref={(el) => {
              tabRefs.current.screenshot = el;
            }}
            type="button"
            role="tab"
            id="tab-screenshot"
            tabIndex={activeTab === "screenshot" ? 0 : -1}
            aria-selected={activeTab === "screenshot"}
            aria-controls="panel-screenshot"
            disabled={isLoading}
            onClick={() => handleTabSwitch("screenshot")}
            onKeyDown={(e) => handleTabKeyDown(e, "screenshot")}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-2.5 min-h-[46px] rounded-lg text-[13px] sm:text-[15px] font-semibold transition-all whitespace-nowrap disabled:opacity-60 ${
              activeTab === "screenshot"
                ? "bg-white text-slate-950 shadow-[0_1px_3px_rgba(15,23,42,0.1)]"
                : "text-slate-600 hover:text-slate-950"
            }`}
          >
            <ImagePlus
              className={`w-4 h-4 shrink-0 ${activeTab === "screenshot" ? "text-teal-700" : ""}`}
              aria-hidden="true"
            />
            <span>{image ? "Image (1)" : "Screenshot"}</span>
          </button>

          <button
            ref={(el) => {
              tabRefs.current.voice = el;
            }}
            type="button"
            role="tab"
            id="tab-voice"
            tabIndex={activeTab === "voice" ? 0 : -1}
            aria-selected={activeTab === "voice"}
            aria-controls="panel-voice"
            disabled={isLoading}
            onClick={() => handleTabSwitch("voice")}
            onKeyDown={(e) => handleTabKeyDown(e, "voice")}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-2.5 min-h-[46px] rounded-lg text-[13px] sm:text-[15px] font-semibold transition-all whitespace-nowrap disabled:opacity-60 ${
              activeTab === "voice"
                ? "bg-white text-slate-950 shadow-[0_1px_3px_rgba(15,23,42,0.1)]"
                : "text-slate-600 hover:text-slate-950"
            }`}
          >
            <Mic
              className={`w-4 h-4 shrink-0 ${activeTab === "voice" ? "text-teal-700" : ""}`}
              aria-hidden="true"
            />
            <span>Speak</span>
          </button>
        </div>

        {/* Tab Panel A: Paste or Type */}
        {activeTab === "text" && (
          <div
            role="tabpanel"
            id="panel-text"
            aria-labelledby="tab-text"
            className="flex flex-col gap-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="scam-text-input"
                className="text-lg font-semibold text-slate-900"
              >
                What are they saying or messaging you?
              </label>
              <div className="flex items-center gap-2">
                {!text && !isLoading && (
                  <button
                    type="button"
                    onClick={handleOneTapPaste}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <ClipboardPaste
                      className="w-3.5 h-3.5 text-teal-700 shrink-0"
                      aria-hidden="true"
                    />
                    Paste Message
                  </button>
                )}
                {text.length > 0 && !isLoading && (
                  <button
                    type="button"
                    onClick={() => {
                      onTextChange("");
                      setPasteHint(null);
                      onClearError();
                    }}
                    className="text-sm font-semibold text-slate-600 hover:text-slate-950 underline underline-offset-4 px-2 py-1 min-h-[38px] whitespace-nowrap"
                  >
                    Clear text
                  </button>
                )}
              </div>
            </div>

            <textarea
              ref={textareaRef}
              id="scam-text-input"
              value={text}
              disabled={isLoading}
              maxLength={MAX_TEXT_LENGTH}
              onChange={(e) => {
                onTextChange(e.target.value);
                setPasteHint(null);
                if (error) onClearError();
              }}
              rows={6}
              placeholder="Paste the SMS, WhatsApp message, or type what the caller is threatening or asking you to do right now..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white focus:border-teal-700 disabled:opacity-65 px-4 py-3.5 text-lg leading-relaxed text-slate-900 placeholder:text-slate-500 transition-colors resize-y min-h-[168px]"
            />

            {pasteHint && (
              <p className="text-sm font-medium text-teal-800">{pasteHint}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
              <span>
                {image
                  ? `Screenshot attached: ${image.fileName}`
                  : "You can also press Ctrl+V / ⌘V to paste a screenshot directly."}
              </span>
              <span className="font-mono tabular-nums text-slate-500">
                {text.length} / {MAX_TEXT_LENGTH}
              </span>
            </div>
          </div>
        )}

        {/* Tab Panel B: Upload Screenshot */}
        {activeTab === "screenshot" && (
          <div
            role="tabpanel"
            id="panel-screenshot"
            aria-labelledby="tab-screenshot"
            className="flex flex-col gap-4"
          >
            <p className="text-lg font-semibold text-slate-900">
              Upload a WhatsApp chat, notice, or SMS screenshot
            </p>

            <input
              ref={fileInputRef}
              id="screenshot-file-input"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={isLoading}
              onChange={handleFileChange}
              className="sr-only"
            />

            {!image ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!isLoading) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center flex flex-col items-center justify-center gap-3 transition-all ${
                  isDragging
                    ? "border-teal-700 bg-teal-50/60"
                    : "border-slate-300 bg-slate-50/75 hover:border-slate-400"
                }`}
              >
                <span className="inline-flex items-center justify-center w-13 h-13 rounded-2xl bg-white border border-slate-200 text-teal-800 shadow-[0_1px_2px_rgba(15,23,42,0.05)]">
                  <Upload className="w-6 h-6" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <p className="text-lg font-bold text-slate-900">
                    Drop a screenshot here or choose from your device
                  </p>
                  <p className="text-sm sm:text-base text-slate-600">
                    PNG, JPG, or WebP up to 5 MB · Paste directly with Ctrl+V /
                    ⌘V
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-1 inline-flex items-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-white border border-slate-300 text-slate-900 hover:bg-slate-100 hover:border-slate-400 disabled:opacity-60 text-base font-semibold transition-all active:scale-[0.99] whitespace-nowrap shadow-[0_1px_2px_rgba(15,23,42,0.05)]"
                >
                  <ImagePlus className="w-5 h-5 text-teal-700" aria-hidden="true" />
                  Choose Screenshot
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <img
                  src={image.previewUrl}
                  alt={`Uploaded screenshot: ${image.fileName}`}
                  className="w-28 h-28 object-cover rounded-xl border border-slate-200 bg-white shrink-0 shadow-xs"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-base font-bold text-slate-900 truncate">
                    {image.fileName}
                  </p>
                  <p className="text-sm text-slate-600 font-mono tabular-nums">
                    {formatMimeLabel(image.mimeType)} ·{" "}
                    {(image.sizeBytes / 1024).toFixed(0)} KB · Ready for live
                    inspection
                  </p>
                  <div className="pt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3.5 py-2 min-h-[44px] rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 disabled:opacity-60 text-sm font-semibold whitespace-nowrap"
                    >
                      Replace Image
                    </button>
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => {
                        onImageChange(null);
                        setLocalUploadError(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-lg border border-red-200 bg-red-50 text-red-800 hover:bg-red-100 disabled:opacity-60 text-sm font-semibold whitespace-nowrap"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="screenshot-note-input"
                className="text-base font-medium text-slate-800"
              >
                Optional note: Did they say anything on the phone too?
              </label>
              <input
                id="screenshot-note-input"
                type="text"
                value={text}
                disabled={isLoading}
                maxLength={MAX_TEXT_LENGTH}
                onChange={(e) => {
                  onTextChange(e.target.value);
                  if (error) onClearError();
                }}
                placeholder="Add any spoken threats or deadlines they mentioned on the call"
                className="w-full rounded-xl border border-slate-300 bg-white focus:border-teal-700 disabled:opacity-65 px-4 py-3 min-h-[48px] text-base sm:text-lg text-slate-900 placeholder:text-slate-500"
              />
            </div>
          </div>
        )}

        {/* Tab Panel C: Live Speech-to-Text */}
        {activeTab === "voice" && (
          <div
            role="tabpanel"
            id="panel-voice"
            aria-labelledby="tab-voice"
            className="flex flex-col gap-4"
          >
            <p className="text-lg font-semibold text-slate-900">
              Speak calmly and tell CalmShield what the caller is saying
            </p>

            {supportStatus !== "supported" ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 flex flex-col gap-3">
                <p className="text-base sm:text-lg text-amber-950 font-medium leading-relaxed">
                  {supportStatus === "insecure_context"
                    ? "Live microphone access requires a secure HTTPS connection. You can type or paste what they said right below."
                    : "Live speech-to-text is not supported in this browser. You can type what they said below or switch to Paste or Type."}
                </p>
                <div>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleTabSwitch("text")}
                    className="px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-base font-semibold whitespace-nowrap"
                  >
                    Switch to Paste or Type
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-6 flex flex-col items-center text-center gap-4">
                <div className="relative inline-flex items-center justify-center">
                  {isListening && (
                    <>
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-2xl bg-red-500/25 calm-ring-pulse"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-2xl bg-red-500/20 calm-ring-pulse-delay"
                      />
                    </>
                  )}
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={toggleListening}
                    aria-pressed={isListening}
                    className={`relative inline-flex items-center justify-center gap-3 px-7 py-4 min-h-[60px] max-w-full rounded-2xl text-lg font-bold transition-all active:scale-[0.98] disabled:opacity-60 sm:whitespace-nowrap ${
                      isListening
                        ? "bg-red-700 text-white hover:bg-red-800 shadow-[0_8px_20px_-6px_rgba(185,28,28,0.5)]"
                        : "bg-slate-900 text-white hover:bg-slate-800 shadow-[0_6px_16px_-6px_rgba(15,23,42,0.4)]"
                    }`}
                  >
                    {isListening ? (
                      <>
                        <MicOff className="w-6 h-6 shrink-0" aria-hidden="true" />
                        <span>Tap to Stop Listening</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-6 h-6 shrink-0" aria-hidden="true" />
                        <span>Tap to Start Speaking</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-base text-slate-700 leading-relaxed max-w-md">
                  {isListening
                    ? "Listening live via your microphone... Speak at a steady pace."
                    : "Tap once and describe the call in your own words. Your live transcript appears below."}
                </p>

                {voiceError && (
                  <div
                    role="alert"
                    className="w-full rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-left space-y-2"
                  >
                    <p className="text-base font-medium text-red-900 leading-snug">
                      {voiceError}
                    </p>
                    {permissionDenied && (
                      <button
                        type="button"
                        onClick={() => {
                          clearVoiceError();
                          handleTabSwitch("text");
                        }}
                        className="text-sm font-semibold text-red-900 underline underline-offset-4 min-h-[36px]"
                      >
                        Type or paste instead
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="voice-transcript-input"
                className="text-base font-medium text-slate-800"
              >
                Live transcript (editable before checking)
              </label>
              <textarea
                id="voice-transcript-input"
                value={
                  interimTranscript
                    ? [text, interimTranscript].filter(Boolean).join(" ")
                    : text
                }
                disabled={isLoading}
                maxLength={MAX_TEXT_LENGTH}
                onChange={(e) => {
                  clearInterim();
                  onTextChange(e.target.value);
                  if (error) onClearError();
                }}
                rows={4}
                placeholder="Your spoken words will appear here, or you can type manually..."
                className="w-full rounded-xl border border-slate-300 bg-white focus:border-teal-700 disabled:opacity-65 px-4 py-3 text-lg leading-relaxed text-slate-900 placeholder:text-slate-500 min-h-[120px]"
              />
            </div>
          </div>
        )}
      </div>

      {/* Honest Error Banner with Retry (preserves user text & screenshot) */}
      {activeErrorMessage && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-red-950"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertCircle
              className="w-5 h-5 text-red-700 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="text-base font-medium leading-snug">
              {activeErrorMessage}
            </p>
          </div>

          {showRetryAction && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                if (isListening) stopListening();
                onRetry();
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white text-sm sm:text-base font-bold transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
              Retry
            </button>
          )}
        </div>
      )}

      {/* Primary CTA & Recovery Entry Trigger */}
      <div className="flex flex-col gap-3 pt-1">
        <button
          type="button"
          onClick={() => {
            if (isListening) stopListening();
            onAnalyze();
          }}
          disabled={isLoading}
          aria-disabled={isLoading || !hasSubmittableInput}
          className="w-full inline-flex items-center justify-center gap-3 px-6 py-4 min-h-[62px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-700 text-white font-display text-xl font-bold tracking-tight transition-all active:scale-[0.99] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_6px_18px_-4px_rgba(15,23,42,0.35)] whitespace-nowrap"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-6 h-6 animate-spin shrink-0" aria-hidden="true" />
              <span>Analyzing Live...</span>
            </>
          ) : (
            <>
              <ShieldAlert className="w-6 h-6 text-teal-300 shrink-0" aria-hidden="true" />
              <span>Check If This Is a Scam</span>
            </>
          )}
        </button>

        <p className="text-center text-sm text-slate-600">
          100% free public tool · Zero sign-in · Pause before transferring money
          or sharing an OTP
        </p>

        <div className="pt-1 border-t border-slate-100">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              if (isListening) stopListening();
              onOpenRecovery();
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl border border-orange-300 bg-orange-50/90 hover:bg-orange-100 disabled:opacity-60 text-orange-950 text-[1.05rem] font-bold transition-all active:scale-[0.99]"
          >
            <span>Already shared an OTP or sent money?</span>
            <ArrowRight
              className="w-5 h-5 shrink-0 text-orange-800"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </section>
  );
}
