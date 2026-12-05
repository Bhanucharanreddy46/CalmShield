import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Trash2,
} from "lucide-react";

const STORAGE_KEY = "calmshield_family_safeword";

interface VoiceCloneSafeWordCardProps {
  verificationQuestions?: string[];
  onSafeWordChange?: (word: string) => void;
  openSignal?: number;
}

export function VoiceCloneSafeWordCard({
  verificationQuestions,
  onSafeWordChange,
  openSignal = 0,
}: VoiceCloneSafeWordCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [savedWord, setSavedWord] = useState("");
  const [draftWord, setDraftWord] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [showWord, setShowWord] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    if (openSignal > 0) {
      setIsOpen(true);
    }
  }, [openSignal]);

  useEffect(() => {
    try {
      const existing = window.localStorage.getItem(STORAGE_KEY) ?? "";
      if (existing) {
        setSavedWord(existing);
        setDraftWord(existing);
        onSafeWordChange?.(existing);
      }
    } catch {
      // Ignore storage access failures in private browsing
    }
  }, [onSafeWordChange]);

  const handleSave = () => {
    const cleaned = draftWord.trim();
    if (!cleaned) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, cleaned);
    } catch {
      // Ignore storage write errors
    }
    setSavedWord(cleaned);
    setIsEditing(false);
    setJustSaved(true);
    onSafeWordChange?.(cleaned);
    window.setTimeout(() => setJustSaved(false), 2400);
  };

  const handleClear = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setSavedWord("");
    setDraftWord("");
    setIsEditing(false);
    setShowWord(false);
    onSafeWordChange?.("");
  };

  return (
    <section
      id="voice-safeword"
      aria-label="Verify a Relative's Voice"
      className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)] scroll-mt-24"
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="voice-clone-safeword-content"
        className="w-full px-5 py-4 min-h-[56px] flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-100 text-slate-800 shrink-0">
            <KeyRound className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
              Verify a Relative&apos;s Voice
            </h2>
            <p className="text-sm text-slate-600 truncate">
              {savedWord
                ? "Family Safe-Word saved on this device · AI voice-clone protection"
                : "Set a Family Safe-Word to stop AI voice-clone scams"}
            </p>
          </div>
        </div>

        {isOpen ? (
          <ChevronUp className="w-5 h-5 text-slate-600 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-5 h-5 text-slate-600 shrink-0" aria-hidden="true" />
        )}
      </button>

      {isOpen && (
        <div
          id="voice-clone-safeword-content"
          className="px-5 pb-5 pt-2 border-t border-slate-200 flex flex-col gap-4"
        >
          <p className="text-base text-slate-700 leading-relaxed">
            AI can now copy a loved one&apos;s voice from a 5-second video. Agree on
            one secret Family Safe-Word (like a childhood nickname or favorite
            sweet). If a panicked voice asks for urgent money, ask for the
            safe-word first.
          </p>

          {savedWord && !isEditing ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-semibold text-slate-600">
                  Saved Family Safe-Word (stored only on this device)
                </p>
                <p className="font-display text-xl font-bold text-slate-900 break-words">
                  {showWord ? savedWord : "••••••••••"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowWord((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-sm font-semibold whitespace-nowrap"
                >
                  {showWord ? (
                    <>
                      <EyeOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Hide
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Show Word
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftWord(savedWord);
                    setIsEditing(true);
                  }}
                  className="px-3.5 py-2 min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-sm font-semibold whitespace-nowrap"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Remove saved Family Safe-Word"
                  className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-800"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
              <div className="flex-1 flex flex-col gap-1.5">
                <label
                  htmlFor="family-safeword-input"
                  className="text-base font-semibold text-slate-900"
                >
                  Your Family Safe-Word
                </label>
                <input
                  id="family-safeword-input"
                  type="text"
                  value={draftWord}
                  onChange={(e) => setDraftWord(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleSave();
                    }
                  }}
                  maxLength={60}
                  placeholder="e.g., Mango Tree, Blue Scooter, Chintu"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 min-h-[48px] text-lg text-slate-900 placeholder:text-slate-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!draftWord.trim()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-base font-semibold transition-colors whitespace-nowrap"
                >
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Save Safe-Word
                </button>
                {isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftWord(savedWord);
                      setIsEditing(false);
                    }}
                    className="px-4 py-2.5 min-h-[48px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-base font-semibold whitespace-nowrap"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          )}

          {justSaved && (
            <p role="status" className="text-sm font-semibold text-emerald-800">
              Family Safe-Word saved privately on this device. Share it in person
              with your family.
            </p>
          )}

          {verificationQuestions && verificationQuestions.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                2 Trick Questions an AI Voice Clone Won&apos;t Know
              </h3>
              <ol className="space-y-2">
                {verificationQuestions.map((question, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-base text-slate-800 leading-relaxed"
                  >
                    <span className="font-mono font-bold text-slate-900 mr-2">
                      Q{idx + 1}.
                    </span>
                    {question}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
