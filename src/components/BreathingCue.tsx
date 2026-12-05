import { useEffect, useState } from "react";
import { Wind, X } from "lucide-react";

const PHASES = [
  {
    cue: "Inhale",
    label: "Breathe in slowly through your nose",
    seconds: 4,
    ringScale: "scale-110 bg-teal-400/30 border-teal-300/70",
  },
  {
    cue: "Hold",
    label: "Hold gently — you are safe right now",
    seconds: 2,
    ringScale: "scale-105 bg-teal-300/25 border-teal-200/75",
  },
  {
    cue: "Exhale",
    label: "Breathe out slowly through your mouth",
    seconds: 4,
    ringScale: "scale-80 bg-teal-500/20 border-teal-400/50",
  },
] as const;

interface BreathingCueButtonProps {
  isOpen: boolean;
  onToggle: () => void;
}

export function BreathingCueButton({
  isOpen,
  onToggle,
}: BreathingCueButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[46px] rounded-xl border text-base font-semibold transition-all active:scale-[0.98] whitespace-nowrap shrink-0 ${
        isOpen
          ? "border-teal-700 bg-teal-900 text-white hover:bg-teal-950 shadow-[0_1px_2px_rgba(15,23,42,0.12)]"
          : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      }`}
    >
      <Wind
        className={`w-4 h-4 shrink-0 ${isOpen ? "text-teal-300" : "text-teal-700"}`}
        aria-hidden="true"
      />
      {isOpen ? "Hide Breathing Guide" : "10-Second Calm Breath"}
    </button>
  );
}

interface BreathingCueBannerProps {
  isOpen: boolean;
  onClose: () => void;
}

export function BreathingCueBanner({
  isOpen,
  onClose,
}: BreathingCueBannerProps) {
  const [phaseState, setPhaseState] = useState<{
    index: number;
    secondsLeft: number;
  }>({
    index: 0,
    secondsLeft: PHASES[0].seconds,
  });

  useEffect(() => {
    if (!isOpen) return;

    setPhaseState({ index: 0, secondsLeft: PHASES[0].seconds });

    const timer = window.setInterval(() => {
      setPhaseState((prev) => {
        if (prev.secondsLeft > 1) {
          return { ...prev, secondsLeft: prev.secondsLeft - 1 };
        }
        const nextIndex = (prev.index + 1) % PHASES.length;
        return {
          index: nextIndex,
          secondsLeft: PHASES[nextIndex].seconds,
        };
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  const current = PHASES[phaseState.index];

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl bg-slate-900 border border-slate-800 text-white px-5 py-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 shadow-[0_10px_30px_-14px_rgba(15,23,42,0.45)]"
    >
      <div className="flex items-center gap-4 min-w-0">
        <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
          <span
            aria-hidden="true"
            className={`absolute inset-0 rounded-full border transition-transform duration-1000 ease-in-out ${current.ringScale}`}
          />
          <span className="relative z-10 inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/10 font-mono font-bold text-lg tabular-nums text-white">
            {phaseState.secondsLeft}
          </span>
        </div>

        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-300">
            4-2-4 Calm Breathing · {current.cue}
          </p>
          <p className="text-base sm:text-lg font-semibold text-white leading-snug">
            {current.label}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Close breathing guide"
        className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-sm sm:text-base font-semibold text-white transition-colors whitespace-nowrap shrink-0"
      >
        <X className="w-4 h-4 shrink-0" aria-hidden="true" />
        I feel steadier
      </button>
    </div>
  );
}
