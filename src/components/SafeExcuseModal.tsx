import { useCallback, useEffect, useRef, useState } from "react";
import {
  BatteryWarning,
  PhoneIncoming,
  PhoneOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

type ExcuseMode = "family_call" | "low_battery";

interface SafeExcuseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function getFormattedClock(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function SafeExcuseModal({ isOpen, onClose }: SafeExcuseModalProps) {
  const [mode, setMode] = useState<ExcuseMode>("family_call");
  const [isMuted, setIsMuted] = useState(false);
  const [callAnswered, setCallAnswered] = useState(false);
  const [batteryCountdown, setBatteryCountdown] = useState(5);
  const [darkLogoFailed, setDarkLogoFailed] = useState(false);
  const [clockText, setClockText] = useState(() => getFormattedClock());

  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringIntervalRef = useRef<number | null>(null);

  const stopRingtone = useCallback(() => {
    if (ringIntervalRef.current !== null) {
      window.clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const playGentleChimeBurst = useCallback((ctx: AudioContext) => {
    const now = ctx.currentTime;
    const notes = [
      { freq: 659.25, start: 0, duration: 0.24 },
      { freq: 830.61, start: 0.22, duration: 0.24 },
      { freq: 987.77, start: 0.44, duration: 0.36 },
      { freq: 830.61, start: 0.92, duration: 0.24 },
      { freq: 987.77, start: 1.14, duration: 0.36 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.14, now + note.start + 0.03);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + note.start + note.duration
      );

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }
  }, []);

  // Reset state whenever modal opens
  useEffect(() => {
    if (isOpen) {
      setMode("family_call");
      setIsMuted(false);
      setCallAnswered(false);
      setBatteryCountdown(5);
      setClockText(getFormattedClock());
    } else {
      stopRingtone();
    }
  }, [isOpen, stopRingtone]);

  // Keep live phone clock updated while open
  useEffect(() => {
    if (!isOpen) return;
    const interval = window.setInterval(() => {
      setClockText(getFormattedClock());
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [isOpen]);

  // Manage Web Audio API ringtone cleanly
  useEffect(() => {
    if (!isOpen || mode !== "family_call" || isMuted || callAnswered) {
      stopRingtone();
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      playGentleChimeBurst(ctx);
      ringIntervalRef.current = window.setInterval(() => {
        if (audioCtxRef.current && audioCtxRef.current.state === "running") {
          playGentleChimeBurst(audioCtxRef.current);
        }
      }, 2400);
    } catch {
      // Browser autoplay restriction; user can still use visual screen
    }

    return () => {
      stopRingtone();
    };
  }, [isOpen, mode, isMuted, callAnswered, playGentleChimeBurst, stopRingtone]);

  // Battery shutdown countdown
  useEffect(() => {
    if (!isOpen || mode !== "low_battery") return;
    setBatteryCountdown(5);
    const interval = window.setInterval(() => {
      setBatteryCountdown((prev) => (prev > 1 ? prev - 1 : 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOpen, mode]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isRinging = mode === "family_call" && !callAnswered && !isMuted;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="safe-excuse-title"
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-slate-900 text-white border border-slate-700/80 rounded-3xl overflow-hidden shadow-[0_24px_64px_-12px_rgba(0,0,0,0.7)] flex flex-col">
        {/* Realistic Subtle Smartphone Status Strip */}
        <div className="px-5 pt-3 pb-1 bg-slate-950/90 flex items-center justify-between text-xs font-mono tabular-nums text-slate-400">
          <span>{clockText}</span>
          <span>{mode === "low_battery" ? "1% · Power Saving" : "5G · VoLTE"}</span>
        </div>

        {/* Top Mode Switcher & Close */}
        <div className="px-4 py-3 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Safe excuse screen type"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-800/90 rounded-xl flex-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "family_call"}
              onClick={() => {
                setMode("family_call");
                setCallAnswered(false);
              }}
              className={`px-3 py-2 min-h-[42px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === "family_call"
                  ? "bg-white text-slate-950 shadow-xs"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Family Call
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "low_battery"}
              onClick={() => {
                setMode("low_battery");
                setCallAnswered(false);
              }}
              className={`px-3 py-2 min-h-[42px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === "low_battery"
                  ? "bg-white text-slate-950 shadow-xs"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Low Battery
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close safe excuse screen"
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Mode 1: Incoming Family Call */}
        {mode === "family_call" && (
          <div className="px-6 py-8 flex flex-col items-center text-center gap-6">
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-emerald-300">
                {callAnswered ? "Safe exit ready" : "Incoming call"}
              </p>
              <h2
                id="safe-excuse-title"
                className="font-display text-3xl font-extrabold tracking-tight text-white"
              >
                Family (Home)
              </h2>
              <p className="text-base text-slate-300">
                {callAnswered
                  ? "Ringtone silenced — hang up the suspicious call now."
                  : isMuted
                    ? "Mobile · Visual incoming call screen (muted)"
                    : "Mobile · Ringing aloud so the caller hears it"}
              </p>
            </div>

            <div className="relative flex items-center justify-center w-28 h-28">
              {isRinging && (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border-2 border-emerald-400/50 calm-ring-pulse"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border-2 border-emerald-400/35 calm-ring-pulse-delay"
                  />
                </>
              )}
              <div className="relative w-24 h-24 rounded-full bg-emerald-600/20 border border-emerald-400/50 flex items-center justify-center text-emerald-300">
                <PhoneIncoming className="w-11 h-11" aria-hidden="true" />
              </div>
            </div>

            {callAnswered ? (
              <div className="w-full rounded-2xl bg-slate-800/90 border border-slate-700 p-4 text-left space-y-2">
                <p className="text-sm font-semibold text-slate-300">
                  Say this out loud and end their call:
                </p>
                <p className="text-lg text-emerald-200 leading-snug font-semibold">
                  “Excuse me, my family is calling from home right now. I have
                  to hang up.”
                </p>
              </div>
            ) : (
              <p className="text-base text-slate-300 leading-relaxed max-w-xs">
                Let the caller hear this ringtone, say{" "}
                <strong className="text-white">
                  “My family is calling, I have to take this,”
                </strong>{" "}
                and hang up right away.
              </p>
            )}

            <div className="w-full flex flex-col gap-3 pt-1">
              {!callAnswered && (
                <button
                  type="button"
                  onClick={() => setCallAnswered(true)}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-4 min-h-[56px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-display text-lg font-bold transition-all active:scale-[0.98] shadow-[0_8px_20px_-6px_rgba(16,185,129,0.5)] whitespace-nowrap"
                >
                  <PhoneIncoming className="w-5 h-5 shrink-0" aria-hidden="true" />
                  Answer Family Call
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                {!callAnswered ? (
                  <button
                    type="button"
                    onClick={() => setIsMuted((prev) => !prev)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-base font-semibold transition-colors whitespace-nowrap"
                  >
                    {isMuted ? (
                      <>
                        <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        Unmute Ring
                      </>
                    ) : (
                      <>
                        <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
                        Mute Ring
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCallAnswered(false)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-base font-semibold transition-colors whitespace-nowrap"
                  >
                    Ring Again
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] rounded-xl bg-red-700 hover:bg-red-600 text-white text-base font-semibold transition-colors whitespace-nowrap"
                >
                  <PhoneOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Close Screen
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mode 2: Low Battery Shutdown */}
        {mode === "low_battery" && (
          <div className="px-6 py-8 flex flex-col items-center text-center gap-6 bg-slate-950">
            <div className="w-24 h-24 rounded-full bg-red-600/20 border border-red-500/45 flex items-center justify-center text-red-400">
              <BatteryWarning className="w-12 h-12" aria-hidden="true" />
            </div>

            <div className="space-y-2 w-full">
              <p className="font-mono text-4xl font-bold tabular-nums text-red-400">
                1% Battery
              </p>
              <h2
                id="safe-excuse-title"
                className="font-display text-2xl font-extrabold text-white"
              >
                Phone Shutting Down
              </h2>
              <p className="text-base text-slate-300 leading-relaxed">
                Powering off in{" "}
                <span className="font-mono font-bold tabular-nums text-white">
                  {batteryCountdown}s
                </span>
                . Show this screen or tell the caller your phone is dying, then
                hang up immediately.
              </p>
              <div className="pt-2 max-w-[220px] mx-auto">
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-red-500 transition-transform duration-700 ease-out origin-left"
                    style={{
                      transform: `scaleX(${Math.max(0.08, batteryCountdown / 5)})`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="w-full rounded-2xl bg-slate-900 border border-slate-800 p-4 text-left space-y-1.5">
              <p className="text-sm font-semibold text-slate-400">
                Safe excuse to say aloud:
              </p>
              <p className="text-lg text-white font-semibold leading-snug">
                “My phone is at 1% battery and shutting off right now—” (End
                call)
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[52px] rounded-2xl bg-white hover:bg-slate-100 text-slate-950 font-display text-base font-bold transition-colors whitespace-nowrap"
            >
              Return to CalmShield
            </button>
          </div>
        )}

        {/* Dark-Surface Brand Lockup */}
        <div className="px-5 py-3 bg-slate-950 border-t border-slate-800/80 flex items-center justify-center">
          {!darkLogoFailed ? (
            <img
              src="/calmshield-logo-dark.svg"
              alt="CalmShield"
              width={118}
              height={24}
              referrerPolicy="no-referrer"
              onError={() => setDarkLogoFailed(true)}
              className="h-5 w-auto block opacity-90"
            />
          ) : (
            <span className="font-display text-xs font-bold tracking-tight text-slate-300">
              CalmShield Safe Exit
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
