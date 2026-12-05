import { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  KeyRound,
  MessageCircle,
  PhoneCall,
  PhoneIncoming,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { RiskLevel, ScamAnalysis } from "../types/scam";
import { buildCybercrimeReportText } from "../lib/scamAnalyzer";

interface AnalysisResultPanelProps {
  analysis: ScamAnalysis | null;
  rawInputText: string;
  familySafeWord: string;
  isLoading: boolean;
  onReset: () => void;
  onOpenSafeExcuse: () => void;
  onOpenRecovery: () => void;
}

interface RiskVisualConfig {
  bannerBg: string;
  ringTrack: string;
  ringStroke: string;
  surfaceBg: string;
  surfaceBorder: string;
  headline: string;
  sublabel: string;
  Icon: typeof ShieldAlert;
}

const RISK_STYLES: Record<RiskLevel, RiskVisualConfig> = {
  CRITICAL_SCAM: {
    bannerBg: "bg-red-700 text-white",
    ringTrack: "stroke-white/25",
    ringStroke: "stroke-white",
    surfaceBg: "bg-red-50/75",
    surfaceBorder: "border-red-200",
    headline: "STOP — THIS IS A SCAM",
    sublabel: "Do not pay, do not share any OTP, and hang up right now.",
    Icon: ShieldAlert,
  },
  HIGH_RISK: {
    bannerBg: "bg-amber-700 text-white",
    ringTrack: "stroke-white/25",
    ringStroke: "stroke-white",
    surfaceBg: "bg-amber-50/80",
    surfaceBorder: "border-amber-200",
    headline: "HIGH RISK — LIKELY SCAM",
    sublabel: "Pause immediately. Do not send money or click any links.",
    Icon: AlertTriangle,
  },
  SUSPICIOUS: {
    bannerBg: "bg-amber-600 text-white",
    ringTrack: "stroke-white/25",
    ringStroke: "stroke-white",
    surfaceBg: "bg-amber-50/80",
    surfaceBorder: "border-amber-200",
    headline: "BE CAREFUL — VERIFY FIRST",
    sublabel: "Check with family or an official number before acting.",
    Icon: AlertTriangle,
  },
  LIKELY_SAFE: {
    bannerBg: "bg-emerald-700 text-white",
    ringTrack: "stroke-white/25",
    ringStroke: "stroke-white",
    surfaceBg: "bg-emerald-50/75",
    surfaceBorder: "border-emerald-200",
    headline: "NO COMMON SCAM HOOK DETECTED",
    sublabel: "Looks calm so far — still never share OTPs or PINs.",
    Icon: ShieldCheck,
  },
};

const LOADING_STAGES = [
  "Scanning for urgency, secrecy, and fake authority hooks",
  "Cross-checking claims against real Indian police, RBI, and bank rules",
  "Drafting your calm exit script, verification questions, and 1930 summary",
];

function ConfidenceRing({
  score,
  trackClass,
  strokeClass,
}: {
  score: number;
  trackClass: string;
  strokeClass: string;
}) {
  const clamped = Math.max(0, Math.min(100, score));
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center w-16 h-16 shrink-0"
      aria-label={`${clamped}% confidence`}
    >
      <svg className="w-16 h-16 -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
        <circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          strokeWidth="4.5"
          className={trackClass}
        />
        <circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={`${strokeClass} transition-[stroke-dashoffset] duration-500 ease-out`}
        />
      </svg>
      <span className="absolute font-mono text-sm font-bold tabular-nums text-white">
        {clamped}%
      </span>
    </div>
  );
}

export function AnalysisResultPanel({
  analysis,
  rawInputText,
  familySafeWord,
  isLoading,
  onReset,
  onOpenSafeExcuse,
  onOpenRecovery,
}: AnalysisResultPanelProps) {
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<
    "script" | "family" | "report" | null
  >(null);
  const [showTrace, setShowTrace] = useState(false);
  const [speakingMode, setSpeakingMode] = useState<"verdict" | "script" | null>(
    null
  );
  const [loadingStageIndex, setLoadingStageIndex] = useState(0);

  useEffect(() => {
    if (!isLoading) {
      setLoadingStageIndex(0);
      return;
    }
    setLoadingStageIndex(0);
    const t1 = window.setTimeout(() => setLoadingStageIndex(1), 650);
    const t2 = window.setTimeout(() => setLoadingStageIndex(2), 1400);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isLoading]);

  useEffect(() => {
    setCheckedSteps({});
    setCopiedKey(null);
    setShowTrace(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setSpeakingMode(null);
    }
  }, [analysis]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleCopy = async (
    text: string,
    key: "script" | "family" | "report"
  ) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      el.setAttribute("readonly", "");
      el.style.position = "absolute";
      el.style.left = "-9999px";
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((current) => (current === key ? null : current));
    }, 2400);
  };

  const stopSpeech = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMode(null);
  };

  const speakText = (spokenText: string, mode: "verdict" | "script") => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingMode === mode) {
      stopSpeech();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.lang = "en-IN";
    utterance.pitch = 1.0;
    utterance.rate = 0.9;
    utterance.onend = () => setSpeakingMode(null);
    utterance.onerror = () => setSpeakingMode(null);
    setSpeakingMode(mode);
    window.speechSynthesis.speak(utterance);
  };

  const handleReadVerdictCalmly = (currentAnalysis: ScamAnalysis) => {
    const realityNarration = currentAnalysis.realityCheck.join(". ");
    const fullSpeech = `Pause and take a slow breath. Reality check: ${realityNarration}. Here is what you can say aloud before hanging up: ${currentAnalysis.escapeScript}`;
    speakText(fullSpeech, "verdict");
  };

  const toggleStep = (index: number) => {
    setCheckedSteps((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  // Loading Skeleton State (mirrors verdict card geometry with live stage highlight)
  if (isLoading) {
    return (
      <section
        aria-live="polite"
        aria-busy="true"
        aria-label="Analyzing your submission live"
        className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_28px_-14px_rgba(15,23,42,0.08)]"
      >
        <div className="bg-slate-900 text-white px-6 py-5 sm:px-7 sm:py-6 space-y-2">
          <p className="text-sm font-semibold text-teal-300">
            Live safety check in progress
          </p>
          <h2 className="font-display text-2xl font-extrabold tracking-tight leading-tight">
            Take a slow breath — checking now
          </h2>
          <p className="text-base text-slate-200 leading-relaxed">
            You do not have to pay, click, or decide anything right now. Every
            claim is being verified in real time.
          </p>
        </div>

        <div className="p-6 sm:p-7 space-y-6">
          <ol className="space-y-3">
            {LOADING_STAGES.map((stage, idx) => {
              const isCompleted = idx < loadingStageIndex;
              const isActive = idx === loadingStageIndex;
              return (
                <li
                  key={stage}
                  className={`rounded-xl border px-4 py-3.5 flex items-center gap-3.5 text-base sm:text-lg font-medium transition-colors ${
                    isActive
                      ? "border-teal-300 bg-teal-50/70 text-slate-950"
                      : isCompleted
                        ? "border-emerald-200 bg-emerald-50/50 text-emerald-950"
                        : "border-slate-200 bg-slate-50/60 text-slate-500"
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-7 h-7 rounded-lg font-mono text-xs font-bold shrink-0 ${
                      isCompleted
                        ? "bg-emerald-700 text-white"
                        : isActive
                          ? "bg-teal-800 text-white"
                          : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      `0${idx + 1}`
                    )}
                  </span>
                  <span>{stage}</span>
                </li>
              );
            })}
          </ol>

          <div aria-hidden="true" className="space-y-4 pt-2 animate-pulse">
            <div className="flex gap-2.5">
              <div className="h-12 flex-1 rounded-xl bg-slate-200/80" />
              <div className="h-12 flex-1 rounded-xl bg-slate-200/80" />
            </div>
            <div className="h-28 rounded-xl bg-slate-100 border border-slate-200/70" />
            <div className="space-y-2.5">
              <div className="h-5 w-44 rounded bg-slate-200/80" />
              <div className="h-4 w-full rounded bg-slate-100" />
              <div className="h-4 w-5/6 rounded bg-slate-100" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Empty / Ready State (Calm Editorial Safety Briefing)
  if (!analysis) {
    return (
      <section
        aria-label="Instant Safety Rules"
        className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-7 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div className="space-y-6">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-teal-800">
              Before you respond to anyone
            </p>
            <h2 className="font-display text-2xl sm:text-[28px] font-extrabold text-slate-950 tracking-tight leading-snug">
              Three Truths Scammers Hide From You
            </h2>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              Paste a suspicious message, upload a screenshot, or speak what the
              caller is saying on the left to get a live safety check, exact
              words to say aloud, and a family alert.
            </p>
          </div>

          <ol className="divide-y divide-slate-200/85 border-t border-b border-slate-200/85">
            <li className="py-5 flex items-start gap-4">
              <span className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-teal-800/85 leading-none pt-1 shrink-0">
                01
              </span>
              <div className="space-y-1">
                <h3 className="font-display text-lg sm:text-xl font-bold text-slate-950 leading-snug">
                  There is no “Digital Arrest” in India
                </h3>
                <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
                  Police, CBI, ED, and Courts never arrest, interrogate, or keep
                  you under watch on Skype, WhatsApp, or Zoom video calls.
                </p>
              </div>
            </li>
            <li className="py-5 flex items-start gap-4">
              <span className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-teal-800/85 leading-none pt-1 shrink-0">
                02
              </span>
              <div className="space-y-1">
                <h3 className="font-display text-lg sm:text-xl font-bold text-slate-950 leading-snug">
                  Banks and RBI never ask for OTPs or test transfers
                </h3>
                <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
                  No officer or bank will ever ask you to move money to a
                  “verification account” or share an OTP to stop an account
                  freeze.
                </p>
              </div>
            </li>
            <li className="py-5 flex items-start gap-4">
              <span className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-teal-800/85 leading-none pt-1 shrink-0">
                03
              </span>
              <div className="space-y-1">
                <h3 className="font-display text-lg sm:text-xl font-bold text-slate-950 leading-snug">
                  Secrecy is the biggest proof of a scam
                </h3>
                <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
                  Anyone who says “do not tell your family” or “stay on this
                  line for 15 minutes” is trying to stop you from thinking
                  clearly.
                </p>
              </div>
            </li>
          </ol>
        </div>

        <div className="rounded-xl bg-orange-50/90 border border-orange-300/90 px-5 py-4 space-y-3 text-base text-orange-950 leading-relaxed">
          <p>
            <strong className="font-bold">
              Already paid or shared an OTP?
            </strong>{" "}
            Act calmly within the first hour to lock accounts and report on{" "}
            <a
              href="tel:1930"
              className="font-mono font-bold text-red-700 underline underline-offset-4"
            >
              1930
            </a>
            .
          </p>
          <button
            type="button"
            onClick={onOpenRecovery}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] rounded-xl bg-white hover:bg-orange-100/70 border border-orange-300 text-orange-950 text-[1.05rem] font-bold transition-all active:scale-[0.99] shadow-[0_1px_2px_rgba(154,52,18,0.08)]"
          >
            <span>Open First-Hour Recovery Checklist</span>
            <ArrowRight
              className="w-5 h-5 shrink-0 text-orange-800"
              aria-hidden="true"
            />
          </button>
        </div>
      </section>
    );
  }

  // Populated Real-Time Analysis Result
  const visual = RISK_STYLES[analysis.riskLevel] ?? RISK_STYLES.SUSPICIOUS;
  const VerdictIcon = visual.Icon;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(analysis.familyAlertText)}`;
  const smsUrl = `sms:?body=${encodeURIComponent(analysis.familyAlertText)}`;
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  const doneStepCount = analysis.whatToDoNow.filter(
    (_, idx) => Boolean(checkedSteps[idx])
  ).length;

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      aria-live="polite"
      aria-label="Scam check verdict and safety steps"
      className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_34px_-14px_rgba(15,23,42,0.1)]"
    >
      {/* 1. High-Contrast Verdict Banner with Confidence Gauge */}
      <div className={`${visual.bannerBg} px-6 py-5 sm:px-7 sm:py-6`}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <VerdictIcon
              className="w-7 h-7 sm:w-8 sm:h-8 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1 min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight leading-tight">
                {visual.headline}
              </h2>
              <p className="text-base text-white/95 font-medium leading-snug">
                {visual.sublabel}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center shrink-0">
            <ConfidenceRing
              score={analysis.confidenceScore}
              trackClass={visual.ringTrack}
              strokeClass={visual.ringStroke}
            />
            <span className="text-xs font-medium text-white/90 mt-1 whitespace-nowrap">
              Confidence
            </span>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-white/25 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm sm:text-base text-white/95">
          <span className="font-bold">{analysis.scamType}</span>
          <span aria-hidden="true" className="text-white/50">
            ·
          </span>
          <span className="text-white/90">Live real-time assessment</span>
        </div>
      </div>

      {/* Main De-escalation Body */}
      <div className="p-5 sm:p-7 flex flex-col gap-7">
        {/* Prominent Elderly-Friendly Audio & Safe-Exit Bar */}
        <div className="flex flex-col gap-2.5">
          <div className={`grid grid-cols-1 gap-2.5 ${canSpeak ? "sm:grid-cols-2" : ""}`}>
            {canSpeak && (
              <button
                type="button"
                onClick={() => handleReadVerdictCalmly(analysis)}
                aria-pressed={speakingMode === "verdict"}
                className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[52px] rounded-xl text-base font-bold transition-all active:scale-[0.99] sm:whitespace-nowrap ${
                  speakingMode === "verdict"
                    ? "bg-red-700 hover:bg-red-800 text-white"
                    : "bg-slate-900 hover:bg-slate-800 text-white shadow-[0_4px_12px_-4px_rgba(15,23,42,0.35)]"
                }`}
              >
                {speakingMode === "verdict" ? (
                  <>
                    <VolumeX className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>Stop Reading</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-5 h-5 shrink-0 text-teal-300" aria-hidden="true" />
                    <span>Read Aloud Calmly</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSafeExcuse}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[52px] rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-base font-bold transition-all active:scale-[0.99] sm:whitespace-nowrap"
            >
              <PhoneIncoming
                className="w-5 h-5 shrink-0 text-amber-800"
                aria-hidden="true"
              />
              <span>Need an Excuse to Hang Up?</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenRecovery}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl border border-orange-300 bg-orange-50/90 hover:bg-orange-100 text-orange-950 text-[1.05rem] font-bold transition-all active:scale-[0.99]"
          >
            <span>Already shared an OTP or sent money?</span>
            <ArrowRight
              className="w-5 h-5 shrink-0 text-orange-800"
              aria-hidden="true"
            />
          </button>
        </div>

        {/* 2. What To Do Right Now (Checkable Physical Steps) */}
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-xl font-bold text-slate-950">
              What To Do Right Now
            </h3>
            <span className="font-mono text-sm font-semibold tabular-nums text-slate-600">
              {doneStepCount} / {analysis.whatToDoNow.length} done
            </span>
          </div>
          <ol className="space-y-2.5">
            {analysis.whatToDoNow.map((step, index) => {
              const done = Boolean(checkedSteps[index]);
              return (
                <li key={index}>
                  <button
                    type="button"
                    onClick={() => toggleStep(index)}
                    aria-pressed={done}
                    className={`w-full text-left flex items-start gap-3.5 px-4 py-3.5 min-h-[56px] rounded-xl border transition-all active:scale-[0.995] ${
                      done
                        ? "bg-emerald-50/80 border-emerald-200 text-emerald-950"
                        : "bg-slate-50/80 border-slate-200 hover:bg-slate-100/80 hover:border-slate-300 text-slate-900"
                    }`}
                  >
                    <span
                      className={`inline-flex items-center justify-center w-7 h-7 rounded-lg font-mono text-sm font-bold shrink-0 mt-0.5 transition-colors ${
                        done
                          ? "bg-emerald-700 text-white"
                          : "bg-slate-900 text-white"
                      }`}
                    >
                      {done ? (
                        <Check className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        index + 1
                      )}
                    </span>
                    <span
                      className={`text-lg leading-snug font-medium ${
                        done
                          ? "line-through text-emerald-900/75"
                          : "text-slate-900"
                      }`}
                    >
                      {step}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        {/* 3. Large-Print Teleprompter Escape Script */}
        <div
          className={`rounded-2xl border ${visual.surfaceBorder} ${visual.surfaceBg} p-5 sm:p-6 space-y-4`}
        >
          <div className="space-y-1">
            <h3 className="font-display text-xl font-bold text-slate-950">
              Read This Aloud Before Hanging Up
            </h3>
            <p className="text-base text-slate-700">
              Say these exact words calmly, then press the red end-call button.
            </p>
          </div>

          <blockquote className="font-display text-xl sm:text-[24px] font-extrabold text-slate-950 leading-snug tracking-tight bg-white/80 border border-slate-200/80 rounded-xl px-4 py-4">
            “{analysis.escapeScript}”
          </blockquote>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleCopy(analysis.escapeScript, "script")}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-base font-semibold transition-colors whitespace-nowrap"
            >
              {copiedKey === "script" ? (
                <>
                  <Check className="w-4 h-4 shrink-0 text-teal-300" aria-hidden="true" />
                  Script Copied
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Copy Escape Script
                </>
              )}
            </button>

            {canSpeak && (
              <button
                type="button"
                onClick={() => speakText(analysis.escapeScript, "script")}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-900 text-base font-semibold transition-colors whitespace-nowrap"
              >
                {speakingMode === "script" ? (
                  <>
                    <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Stop Script
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4 shrink-0 text-teal-700" aria-hidden="true" />
                    Play Script
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* 4. Alert a Trusted Family Member */}
        <div className="pt-5 border-t border-slate-200/85 space-y-4">
          <div className="space-y-1">
            <h3 className="font-display text-xl font-bold text-slate-950">
              Alert a Trusted Family Member
            </h3>
            <p className="text-base text-slate-600">
              Breaking secrecy stops the scammer&apos;s pressure immediately.
            </p>
          </div>

          <p className="text-lg text-slate-900 leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-4">
            {analysis.familyAlertText}
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleCopy(analysis.familyAlertText, "family")}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-900 text-base font-semibold transition-colors whitespace-nowrap"
            >
              {copiedKey === "family" ? (
                <>
                  <Check
                    className="w-4 h-4 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                  Message Copied
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Copy Family Alert
                </>
              )}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-base font-semibold transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              Send on WhatsApp
            </a>

            <a
              href={smsUrl}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-900 text-base font-semibold transition-colors whitespace-nowrap"
            >
              Send SMS
            </a>
          </div>
        </div>

        {/* 5. Reality Check */}
        <div className="pt-5 border-t border-slate-200/85 space-y-3">
          <h3 className="font-display text-xl font-bold text-slate-950">
            Calm Reality Check
          </h3>
          <ul className="space-y-3">
            {analysis.realityCheck.map((fact, idx) => (
              <li
                key={idx}
                className="flex items-start gap-3 text-lg text-slate-800 leading-relaxed"
              >
                <CheckCircle2
                  className="w-5 h-5 text-teal-700 shrink-0 mt-1"
                  aria-hidden="true"
                />
                <span>{fact}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* 6. Psychological Pressure Tactics Detected */}
        {analysis.tacticsDetected.length > 0 && (
          <div className="space-y-3 pt-5 border-t border-slate-200/85">
            <h3 className="font-display text-xl font-bold text-slate-950">
              Pressure Tactics Spotted in This Hook
            </h3>
            <dl className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {analysis.tacticsDetected.map((item, idx) => (
                <div key={idx} className="p-4 bg-slate-50/50 space-y-1">
                  <dt className="font-display text-base sm:text-lg font-bold text-slate-950">
                    {item.tactic}
                  </dt>
                  <dd className="text-base sm:text-lg text-slate-700 leading-relaxed">
                    {item.evidence}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {/* 7. AI Voice-Clone Verification Questions */}
        {analysis.verificationQuestions &&
          analysis.verificationQuestions.length > 0 && (
            <div className="pt-5 border-t border-slate-200/85 space-y-3">
              <div className="flex items-start gap-2.5">
                <KeyRound
                  className="w-5 h-5 text-teal-800 shrink-0 mt-1"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <h3 className="font-display text-xl font-bold text-slate-950">
                    If It Sounds Like a Relative (AI Voice-Clone Test)
                  </h3>
                  <p className="text-base text-slate-600">
                    {familySafeWord
                      ? "Ask for your saved Family Safe-Word, or ask one of these 2 personal questions an AI voice clone won't know:"
                      : "Ask one of these 2 personal trick questions an AI voice clone won't know:"}
                  </p>
                </div>
              </div>

              <ol className="space-y-2.5">
                {analysis.verificationQuestions.map((question, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-base sm:text-lg text-slate-900 leading-relaxed"
                  >
                    <span className="font-mono font-bold text-teal-800 mr-2">
                      Q{idx + 1}.
                    </span>
                    {question}
                  </li>
                ))}
              </ol>
            </div>
          )}

        {/* 8. 1930 Cybercrime Incident Report Generator (Strict Plain-Text Entities) */}
        <div className="pt-5 border-t border-slate-200/85 space-y-4">
          <div className="flex items-start gap-2.5">
            <FileText
              className="w-5 h-5 text-red-700 shrink-0 mt-1"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h3 className="font-display text-xl font-bold text-slate-950">
                1930 Cybercrime Incident Report
              </h3>
              <p className="text-base text-slate-600">
                Extracted strictly as safe plain text — copy and paste into{" "}
                <a
                  href="https://cybercrime.gov.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-slate-900 underline underline-offset-4"
                >
                  cybercrime.gov.in
                </a>{" "}
                or read to a 1930 officer.
              </p>
            </div>
          </div>

          <dl className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-slate-50/70 text-base overflow-hidden">
            <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
              <dt className="font-semibold text-slate-700 shrink-0">
                Impersonated Org
              </dt>
              <dd className="text-slate-950 font-medium sm:text-right break-words">
                {analysis.extractedEntities?.impersonatedOrg ||
                  "None identified"}
              </dd>
            </div>
            <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 bg-white/60">
              <dt className="font-semibold text-slate-700 shrink-0">
                Phone Numbers
              </dt>
              <dd className="font-mono tabular-nums text-slate-950 sm:text-right break-all">
                {analysis.extractedEntities?.phoneNumbers?.length
                  ? analysis.extractedEntities.phoneNumbers.join(", ")
                  : "None in text (add from call log)"}
              </dd>
            </div>
            <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
              <dt className="font-semibold text-slate-700 shrink-0">UPI IDs</dt>
              <dd className="font-mono text-slate-950 sm:text-right break-all">
                {analysis.extractedEntities?.upiIds?.length
                  ? analysis.extractedEntities.upiIds.join(", ")
                  : "None detected"}
              </dd>
            </div>
            <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 bg-white/60">
              <dt className="font-semibold text-slate-700 shrink-0">
                Suspicious URLs
              </dt>
              <dd className="font-mono text-slate-950 sm:text-right break-all">
                {analysis.extractedEntities?.urls?.length
                  ? analysis.extractedEntities.urls.join(", ")
                  : "None detected"}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                handleCopy(
                  buildCybercrimeReportText(analysis, rawInputText),
                  "report"
                )
              }
              className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] max-w-full rounded-xl bg-red-700 hover:bg-red-800 text-white text-base font-bold transition-all active:scale-[0.99] sm:whitespace-nowrap"
            >
              {copiedKey === "report" ? (
                <>
                  <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>1930 Report Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>Copy 1930 Cybercrime Report</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 9. Expandable 3-Stage Reasoning Trace */}
        <div className="border-t border-slate-200/85 pt-4">
          <button
            type="button"
            onClick={() => setShowTrace((prev) => !prev)}
            aria-expanded={showTrace}
            aria-controls="reasoning-trace-panel"
            className="w-full flex items-center justify-between gap-3 py-2 min-h-[44px] text-left text-base font-semibold text-slate-700 hover:text-slate-950 transition-colors"
          >
            <span>How CalmShield evaluated this hook (3-stage trace)</span>
            {showTrace ? (
              <ChevronUp className="w-5 h-5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-5 h-5 shrink-0" aria-hidden="true" />
            )}
          </button>

          {showTrace && (
            <div
              id="reasoning-trace-panel"
              className="mt-2 rounded-xl bg-slate-50 border border-slate-200 p-4 text-base text-slate-700 leading-relaxed"
            >
              {analysis.reasoningTrace}
            </div>
          )}
        </div>

        {/* 10. Report & Reset Footer Actions */}
        <div className="pt-4 border-t border-slate-200/85 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="tel:1930"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-red-700 hover:bg-red-800 text-white text-base font-semibold transition-colors whitespace-nowrap"
            >
              <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
              Call 1930 Helpline
            </a>
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-base font-semibold transition-colors whitespace-nowrap"
            >
              Report at cybercrime.gov.in
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
          </div>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-base font-semibold transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
            Check Another
          </button>
        </div>
      </div>
    </motion.section>
  );
}
