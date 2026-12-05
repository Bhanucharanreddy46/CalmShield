import { useEffect, useState } from "react";
import { Wind, X } from "lucide-react";

const PHASES = [
  { label: "Breathe in slowly through your nose", seconds: 4 },
  { label: "Hold gently — you are safe right now", seconds: 2 },
  { label: "Breathe out slowly through your mouth", seconds: 4 },
];

export function BreathingCue() {
  const [active, setActive] = useState(false);
  const [phaseState, setPhaseState] = useState({
    index: 0,
    secondsLeft: PHASES[0].seconds,
  });

  useEffect(() => {
    if (!active) return;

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
  }, [active]);

  const handleToggle = () => {
    if (active) {
      setActive(false);
    } else {
      setPhaseState({ index: 0, secondsLeft: PHASES[0].seconds });
      setActive(true);
    }
  };

  if (!active) {
    return (
      <button
        type="button"
        onClick={handleToggle}
        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 text-base font-medium transition-colors whitespace-nowrap shrink-0"
      >
        <Wind className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
        10-Second Calm Breath
      </button>
    );
  }

  const current = PHASES[phaseState.index];

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-900 text-white"
    >
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/15 font-mono font-semibold text-lg tabular-nums shrink-0">
          {phaseState.secondsLeft}
        </span>
        <span className="text-base sm:text-lg font-medium">{current.label}</span>
      </div>
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Close breathing guide"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg bg-white/15 hover:bg-white/25 text-sm font-medium text-white transition-colors whitespace-nowrap"
      >
        <X className="w-4 h-4" aria-hidden="true" />
        I feel steadier
      </button>
    </div>
  );
}
