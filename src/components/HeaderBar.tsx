import { useState } from "react";
import { ExternalLink, PhoneCall, ShieldCheck } from "lucide-react";

interface HeaderBarProps {
  onHomeClick?: () => void;
}

export function HeaderBar({ onHomeClick }: HeaderBarProps) {
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <a
          href="#top"
          onClick={() => onHomeClick?.()}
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

        <div
          aria-label="India Cybercrime Emergency Helpline"
          className="flex items-center justify-between sm:justify-start gap-2 sm:gap-3 bg-red-50 border border-red-200 rounded-xl px-3 py-1.5 text-red-950 overflow-x-auto"
        >
          <span className="text-xs sm:text-sm font-semibold text-red-900 whitespace-nowrap shrink-0">
            <span className="hidden sm:inline">India Cybercrime Helpline:</span>
            <span className="sm:hidden">Cybercrime Helpline:</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="tel:1930"
              className="inline-flex items-center gap-1 font-mono font-semibold text-sm sm:text-base tabular-nums text-red-700 hover:text-red-900 underline decoration-red-300 underline-offset-4 whitespace-nowrap min-h-[36px] px-0.5"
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
