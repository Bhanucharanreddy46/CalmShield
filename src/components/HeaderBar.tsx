import { useState } from "react";
import { ExternalLink, PhoneCall, ShieldCheck } from "lucide-react";

interface HeaderBarProps {
  activeView: "home" | "recovery";
  onSelectHome: () => void;
  onSelectRecovery: () => void;
  onJumpToSafeWord: () => void;
}

export function HeaderBar({
  activeView,
  onSelectHome,
  onSelectRecovery,
  onJumpToSafeWord,
}: HeaderBarProps) {
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/85 shadow-[0_1px_0_rgba(15,23,42,0.03)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        {/* Zone 1: Brand Lockup */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectHome();
          }}
          aria-label="CalmShield home"
          className="inline-flex items-center gap-2 text-slate-900 whitespace-nowrap shrink-0 min-h-[44px] focus-visible:rounded-lg"
        >
          {!logoFailed ? (
            <img
              src="/calmshield-logo.svg"
              alt="CalmShield"
              width={176}
              height={36}
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="h-8 sm:h-9 w-auto block"
            />
          ) : (
            <>
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-900 text-white shrink-0">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="font-display text-lg sm:text-2xl font-extrabold tracking-tight text-slate-900">
                CalmShield
              </span>
            </>
          )}
        </a>

        {/* Zone 2: Desktop Single-Line Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1"
        >
          <button
            type="button"
            onClick={onSelectHome}
            aria-current={activeView === "home" ? "page" : undefined}
            className={`relative px-3.5 py-2 min-h-[44px] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 rounded-lg ${
              activeView === "home"
                ? "text-teal-900 bg-teal-50/70"
                : "text-slate-600 hover:text-slate-950 hover:bg-slate-100/70"
            }`}
          >
            Live Check
            {activeView === "home" && (
              <span
                aria-hidden="true"
                className="absolute inset-x-3 -bottom-2.5 h-0.5 rounded-full bg-teal-700"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onSelectRecovery}
            aria-current={activeView === "recovery" ? "page" : undefined}
            className={`relative px-3.5 py-2 min-h-[44px] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 rounded-lg ${
              activeView === "recovery"
                ? "text-teal-900 bg-teal-50/70"
                : "text-slate-600 hover:text-slate-950 hover:bg-slate-100/70"
            }`}
          >
            First-Hour Recovery
            {activeView === "recovery" && (
              <span
                aria-hidden="true"
                className="absolute inset-x-3 -bottom-2.5 h-0.5 rounded-full bg-teal-700"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onJumpToSafeWord}
            className="px-3.5 py-2 min-h-[44px] text-sm font-semibold text-slate-600 hover:text-slate-950 hover:bg-slate-100/70 transition-colors whitespace-nowrap shrink-0 rounded-lg"
          >
            Voice Safe-Word
          </button>
        </nav>

        {/* Zone 3: Emergency Helpline Strip */}
        <div
          aria-label="India Cybercrime Emergency Helpline"
          className="flex items-center justify-between sm:justify-start gap-2 sm:gap-2.5 bg-red-50/90 border border-red-200/90 rounded-xl px-3 py-1.5 text-red-950 overflow-x-auto shrink-0"
        >
          <span className="text-xs sm:text-sm font-semibold text-red-900 whitespace-nowrap shrink-0">
            Cybercrime Helpline:
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="tel:1930"
              className="inline-flex items-center gap-1 font-mono font-bold text-sm sm:text-base tabular-nums text-red-700 hover:text-red-900 underline decoration-red-300 underline-offset-4 whitespace-nowrap min-h-[36px] px-0.5"
            >
              <PhoneCall className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              1930
            </a>
            <span aria-hidden="true" className="text-red-300 font-semibold">
              |
            </span>
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-xs sm:text-sm text-red-800 hover:text-red-950 underline decoration-red-300 underline-offset-4 whitespace-nowrap min-h-[36px] px-0.5"
            >
              cybercrime.gov.in
              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}
