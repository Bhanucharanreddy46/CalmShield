import { useRef, useState } from "react";
import { PhoneIncoming, ShieldCheck } from "lucide-react";
import { HeaderBar } from "./components/HeaderBar";
import { BreathingCueBanner, BreathingCueButton } from "./components/BreathingCue";
import {
  PanicInputPanel,
  type InputTab,
  type UploadedImageState,
} from "./components/PanicInputPanel";
import { AnalysisResultPanel } from "./components/AnalysisResultPanel";
import { SafeExcuseModal } from "./components/SafeExcuseModal";
import { VoiceCloneSafeWordCard } from "./components/VoiceCloneSafeWordCard";
import { FirstHourRecoveryView } from "./components/FirstHourRecoveryView";
import { useScamAnalysis } from "./hooks/useScamAnalysis";

export default function App() {
  const [text, setText] = useState("");
  const [image, setImage] = useState<UploadedImageState | null>(null);
  const [activeTab, setActiveTab] = useState<InputTab>("text");
  const [safeExcuseOpen, setSafeExcuseOpen] = useState(false);
  const [breathingOpen, setBreathingOpen] = useState(false);
  const [safeWordOpenSignal, setSafeWordOpenSignal] = useState(0);
  const [familySafeWord, setFamilySafeWord] = useState("");
  const [activeView, setActiveView] = useState<"home" | "recovery">("home");
  const [footerLogoFailed, setFooterLogoFailed] = useState(false);

  const {
    analysis,
    isLoading,
    error,
    analyze,
    retry,
    clearError,
    reset: resetAnalysis,
  } = useScamAnalysis();

  const resultsRef = useRef<HTMLDivElement | null>(null);

  const scrollToResultsOnMobile = () => {
    if (window.innerWidth < 1024 && resultsRef.current) {
      resultsRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const openRecoveryMode = () => {
    setActiveView("recovery");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const exitRecoveryMode = () => {
    setActiveView("home");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleJumpToSafeWord = () => {
    setActiveView("home");
    setSafeWordOpenSignal((prev) => prev + 1);
    window.setTimeout(() => {
      const target = document.getElementById("voice-safeword");
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  const handleAnalyze = () => {
    analyze(
      {
        text,
        imageBase64: image?.base64,
        imageMimeType: image?.mimeType,
      },
      scrollToResultsOnMobile
    );
  };

  const handleRetry = () => {
    retry(scrollToResultsOnMobile);
  };

  const handleReset = () => {
    setText("");
    setImage(null);
    resetAnalysis();
    setActiveTab("text");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div id="top" className="min-h-screen flex flex-col text-slate-900">
      <HeaderBar
        activeView={activeView}
        onSelectHome={exitRecoveryMode}
        onSelectRecovery={openRecoveryMode}
        onJumpToSafeWord={handleJumpToSafeWord}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 flex flex-col gap-6">
        {activeView === "recovery" ? (
          <FirstHourRecoveryView
            analysis={analysis}
            rawInputText={text}
            onBack={exitRecoveryMode}
            onOpenSafeExcuse={() => setSafeExcuseOpen(true)}
          />
        ) : (
          <>
            {/* Calm Authoritative Hero Strip */}
            <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <p className="text-sm font-semibold text-teal-800">
                  Free Public Protection · Real-Time Scam Check · Zero Sign-In
                </p>
                <h1 className="font-display text-[28px] sm:text-[36px] font-extrabold tracking-[-0.03em] text-slate-950 leading-[1.12]">
                  Pause. Breathe. Check before you pay or share anything.
                </h1>
                <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                  Scammers rush you so you cannot think. Share the call,
                  message, or screenshot below for a calm, plain-English safety
                  check.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSafeExcuseOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[46px] rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-base font-semibold transition-all active:scale-[0.98] whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(180,83,9,0.08)]"
                >
                  <PhoneIncoming
                    className="w-4 h-4 text-amber-800 shrink-0"
                    aria-hidden="true"
                  />
                  Need an Excuse to Hang Up?
                </button>
                <BreathingCueButton
                  isOpen={breathingOpen}
                  onToggle={() => setBreathingOpen((prev) => !prev)}
                />
              </div>
            </section>

            {/* Anchored 4-2-4 Calm Breathing Pacer (does not shift hero buttons) */}
            <BreathingCueBanner
              isOpen={breathingOpen}
              onClose={() => setBreathingOpen(false)}
            />

            {/* Single-Screen Two-Column Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-start">
              <div className="lg:col-span-6 flex flex-col gap-5">
                <PanicInputPanel
                  text={text}
                  onTextChange={setText}
                  image={image}
                  onImageChange={setImage}
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  onAnalyze={handleAnalyze}
                  onRetry={handleRetry}
                  isLoading={isLoading}
                  error={error}
                  onClearError={clearError}
                  onOpenRecovery={openRecoveryMode}
                />

                <VoiceCloneSafeWordCard
                  verificationQuestions={analysis?.verificationQuestions}
                  onSafeWordChange={setFamilySafeWord}
                  openSignal={safeWordOpenSignal}
                />
              </div>

              <div ref={resultsRef} className="lg:col-span-6">
                <AnalysisResultPanel
                  analysis={analysis}
                  rawInputText={text}
                  familySafeWord={familySafeWord}
                  isLoading={isLoading}
                  onReset={handleReset}
                  onOpenSafeExcuse={() => setSafeExcuseOpen(true)}
                  onOpenRecovery={openRecoveryMode}
                />
              </div>
            </div>
          </>
        )}
      </main>

      <SafeExcuseModal
        isOpen={safeExcuseOpen}
        onClose={() => setSafeExcuseOpen(false)}
      />

      <footer className="border-t border-slate-200/85 bg-white/90 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-sm sm:text-base text-slate-600">
          <div className="flex flex-wrap items-center gap-3">
            {!footerLogoFailed ? (
              <img
                src="/calmshield-logo.svg"
                alt="CalmShield"
                width={136}
                height={28}
                referrerPolicy="no-referrer"
                onError={() => setFooterLogoFailed(true)}
                className="h-6 w-auto block"
              />
            ) : (
              <span className="inline-flex items-center gap-1.5 font-display font-bold text-slate-900">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                CalmShield
              </span>
            )}
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>Free public protection · Zero sign-in required</span>
          </div>
          <p>
            National Cybercrime Helpline:{" "}
            <a
              href="tel:1930"
              className="font-mono font-bold text-slate-900 underline underline-offset-4"
            >
              1930
            </a>{" "}
            ·{" "}
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-900 underline underline-offset-4"
            >
              cybercrime.gov.in
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
