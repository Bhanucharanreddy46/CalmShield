import { useRef, useState } from "react";
import { PhoneIncoming, ShieldCheck } from "lucide-react";
import { HeaderBar } from "./components/HeaderBar";
import { BreathingCue } from "./components/BreathingCue";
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
    <div id="top" className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <HeaderBar onHomeClick={exitRecoveryMode} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 flex flex-col gap-5">
        {activeView === "recovery" ? (
          <FirstHourRecoveryView
            analysis={analysis}
            rawInputText={text}
            onBack={exitRecoveryMode}
            onOpenSafeExcuse={() => setSafeExcuseOpen(true)}
          />
        ) : (
          <>
            {/* Calm Reassuring Hero Strip */}
            <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
              <div className="space-y-1 max-w-2xl">
                <h1 className="font-display text-2xl sm:text-[32px] font-extrabold tracking-tight text-slate-900 leading-tight">
                  Pause. Breathe. Check before you pay or share anything.
                </h1>
                <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
                  Scammers rush you so you cannot think. Share the call,
                  message, or screenshot below for a calm, real-time safety
                  check.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSafeExcuseOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-base font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <PhoneIncoming
                    className="w-4 h-4 text-amber-800 shrink-0"
                    aria-hidden="true"
                  />
                  Need an Excuse to Hang Up?
                </button>
                <BreathingCue />
              </div>
            </section>

            {/* Single-Screen Two-Column Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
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

      <footer className="border-t border-slate-200 bg-white mt-8">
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
              className="font-mono font-semibold text-slate-900 underline underline-offset-4"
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
