import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  PhoneCall,
  PhoneIncoming,
  RotateCcw,
  ShieldAlert,
  UserCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { ScamAnalysis } from "../types/scam";
import {
  buildRecoveryIncidentSummary,
  buildRecoverySpeechText,
  EMPTY_RECOVERY_NOTES,
  RECOVERY_STATE_STORAGE_KEY,
  sanitizePhoneForTel,
  sanitizePhoneForWhatsApp,
  shouldShowOtpGuidance,
  shouldShowTransferGuidance,
  STATUS_LABELS,
  TRUSTED_CONTACT_STORAGE_KEY,
  type PersistedRecoveryState,
  type RecoveryNotes,
  type RecoveryStatus,
  type TrustedContact,
} from "../lib/recoveryChecklist";

interface FirstHourRecoveryViewProps {
  analysis: ScamAnalysis | null;
  rawInputText: string;
  onBack: () => void;
  onOpenSafeExcuse: () => void;
}

const STEP_IDS = ["step-1", "step-2", "step-3", "step-4", "step-5"] as const;

function loadPersistedRecoveryState(): PersistedRecoveryState {
  if (typeof window === "undefined") {
    return {
      status: "both",
      completedStepIds: [],
      notes: { ...EMPTY_RECOVERY_NOTES },
    };
  }
  try {
    const raw = window.localStorage.getItem(RECOVERY_STATE_STORAGE_KEY);
    if (!raw) {
      return {
        status: "both",
        completedStepIds: [],
        notes: { ...EMPTY_RECOVERY_NOTES },
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedRecoveryState>;
    const validStatus: RecoveryStatus =
      parsed.status === "otp_shared" ||
      parsed.status === "money_transferred" ||
      parsed.status === "both"
        ? parsed.status
        : "both";
    const completedStepIds = Array.isArray(parsed.completedStepIds)
      ? parsed.completedStepIds.filter(
          (id): id is string => typeof id === "string"
        )
      : [];
    const notes: RecoveryNotes = {
      bankName:
        typeof parsed.notes?.bankName === "string" ? parsed.notes.bankName : "",
      amountSent:
        typeof parsed.notes?.amountSent === "string"
          ? parsed.notes.amountSent
          : "",
      utrReference:
        typeof parsed.notes?.utrReference === "string"
          ? parsed.notes.utrReference
          : "",
      extraNotes:
        typeof parsed.notes?.extraNotes === "string"
          ? parsed.notes.extraNotes
          : "",
      acknowledgementId:
        typeof parsed.notes?.acknowledgementId === "string"
          ? parsed.notes.acknowledgementId
          : "",
    };
    return { status: validStatus, completedStepIds, notes };
  } catch {
    return {
      status: "both",
      completedStepIds: [],
      notes: { ...EMPTY_RECOVERY_NOTES },
    };
  }
}

function loadTrustedContact(): TrustedContact | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TRUSTED_CONTACT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TrustedContact>;
    if (
      typeof parsed.name === "string" &&
      typeof parsed.phone === "string" &&
      parsed.phone.trim()
    ) {
      return { name: parsed.name.trim(), phone: parsed.phone.trim() };
    }
    return null;
  } catch {
    return null;
  }
}

export function FirstHourRecoveryView({
  analysis,
  rawInputText,
  onBack,
  onOpenSafeExcuse,
}: FirstHourRecoveryViewProps) {
  const initialState = useMemo(() => loadPersistedRecoveryState(), []);
  const [status, setStatus] = useState<RecoveryStatus>(initialState.status);
  const [completedStepIds, setCompletedStepIds] = useState<string[]>(
    initialState.completedStepIds
  );
  const [notes, setNotes] = useState<RecoveryNotes>(initialState.notes);

  const [trustedContact, setTrustedContact] = useState<TrustedContact | null>(
    () => loadTrustedContact()
  );
  const [showContactForm, setShowContactForm] = useState(false);
  const [contactNameDraft, setContactNameDraft] = useState(
    () => loadTrustedContact()?.name ?? ""
  );
  const [contactPhoneDraft, setContactPhoneDraft] = useState(
    () => loadTrustedContact()?.phone ?? ""
  );
  const [contactError, setContactError] = useState<string | null>(null);

  const [copiedKey, setCopiedKey] = useState<
    "notes" | "report1930" | "familyUpdate" | null
  >(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const canSpeak =
    typeof window !== "undefined" && "speechSynthesis" in window;

  // Persist recovery checklist progress & notes locally
  useEffect(() => {
    try {
      const payload: PersistedRecoveryState = {
        status,
        completedStepIds,
        notes,
      };
      window.localStorage.setItem(
        RECOVERY_STATE_STORAGE_KEY,
        JSON.stringify(payload)
      );
    } catch {
      // Ignore storage write errors in restricted browsing modes
    }
  }, [status, completedStepIds, notes]);

  // Stop speech cleanly when leaving the view
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const isStepDone = (id: string) => completedStepIds.includes(id);

  const toggleStep = (id: string) => {
    setCompletedStepIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const updateNote = (field: keyof RecoveryNotes, value: string) => {
    setNotes((prev) => ({ ...prev, [field]: value }));
  };

  const handleSpeakSteps = () => {
    if (!canSpeak) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      buildRecoverySpeechText(status)
    );
    utterance.lang = "en-IN";
    utterance.rate = 0.9;
    utterance.pitch = 1.0;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const copyToClipboard = async (
    text: string,
    key: "notes" | "report1930" | "familyUpdate"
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

  const handleCopySummary = (key: "notes" | "report1930") => {
    const summary = buildRecoveryIncidentSummary({
      status,
      notes,
      analysis,
      rawInputText,
    });
    copyToClipboard(summary, key);
  };

  const handleSaveTrustedContact = () => {
    const cleanedPhone = sanitizePhoneForTel(contactPhoneDraft);
    if (!cleanedPhone || cleanedPhone.replace(/\D/g, "").length < 7) {
      setContactError(
        "Please enter a valid phone number (at least 7 digits)."
      );
      return;
    }
    const saved: TrustedContact = {
      name: contactNameDraft.trim() || "Trusted Family Member",
      phone: contactPhoneDraft.trim(),
    };
    try {
      window.localStorage.setItem(
        TRUSTED_CONTACT_STORAGE_KEY,
        JSON.stringify(saved)
      );
    } catch {
      // Ignore storage errors
    }
    setTrustedContact(saved);
    setContactError(null);
    setShowContactForm(false);
  };

  const handleRemoveTrustedContact = () => {
    try {
      window.localStorage.removeItem(TRUSTED_CONTACT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setTrustedContact(null);
    setContactNameDraft("");
    setContactPhoneDraft("");
    setShowContactForm(false);
  };

  const handleResetChecks = () => {
    setCompletedStepIds([]);
  };

  const trustedTel = trustedContact
    ? sanitizePhoneForTel(trustedContact.phone)
    : "";
  const trustedWa = trustedContact
    ? sanitizePhoneForWhatsApp(trustedContact.phone)
    : "";

  const calmFamilyUpdateText = [
    "Hi, I need your calm help for a few minutes. I was pressured by a suspected scammer and may have shared an OTP or sent money.",
    notes.bankName.trim() ? `Bank/App: ${notes.bankName.trim()}.` : "",
    notes.acknowledgementId.trim()
      ? `Cybercrime 1930 Acknowledgement ID: ${notes.acknowledgementId.trim()}.`
      : "I am locking my bank account and reporting on 1930 right now.",
    "Please call me back when you see this so we can track the follow-ups together.",
  ]
    .filter(Boolean)
    .join(" ");

  const whatsappContactHref = trustedWa
    ? `https://wa.me/${trustedWa}?text=${encodeURIComponent(calmFamilyUpdateText)}`
    : `https://wa.me/?text=${encodeURIComponent(calmFamilyUpdateText)}`;
  const smsContactHref = trustedTel
    ? `sms:${trustedTel}?body=${encodeURIComponent(calmFamilyUpdateText)}`
    : `sms:?body=${encodeURIComponent(calmFamilyUpdateText)}`;

  const showOtpGuidance = shouldShowOtpGuidance(status);
  const showTransferGuidance = shouldShowTransferGuidance(status);
  const completedCount = STEP_IDS.filter((id) => isStepDone(id)).length;

  return (
    <div className="max-w-4xl w-full mx-auto flex flex-col gap-5">
      {/* Top Navigation Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[48px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-base font-semibold transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
          {analysis ? "Back to Verdict" : "Back to Home"}
        </button>

        <div className="flex items-center gap-3 text-base text-slate-700">
          <span className="font-mono font-semibold tabular-nums text-slate-900">
            {completedCount} / {STEP_IDS.length}
          </span>
          <span>steps completed</span>
          {completedCount > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <button
                type="button"
                onClick={handleResetChecks}
                className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700 hover:text-slate-900 underline underline-offset-4 min-h-[36px] whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset Checks
              </button>
            </>
          )}
        </div>
      </div>

      {/* Header Banner & Accessibility Action Bar */}
      <section
        aria-label="First-Hour Recovery Header"
        className="bg-white border border-amber-300/90 rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_34px_-14px_rgba(15,23,42,0.09)]"
      >
        <div className="bg-amber-50/90 border-b border-amber-200 px-5 py-5 sm:px-7 sm:py-6 space-y-4">
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="w-7 h-7 sm:w-8 sm:h-8 text-amber-800 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1.5 flex-1 min-w-0">
              <p className="text-sm font-semibold text-amber-900">
                First-Hour Recovery Checklist · Saved automatically on this device
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 leading-tight">
                Stop Further Loss Right Now
              </h1>
              <p className="text-lg text-slate-800 leading-relaxed">
                Mistakes happen under pressure. Do not negotiate with the caller
                or send &ldquo;reversal fees.&rdquo; Follow these steps in order.
              </p>
            </div>
          </div>

          {/* Recovery Progress Bar */}
          <div className="pt-1 space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-sm font-semibold">
              <span className="text-amber-950">
                {completedCount === STEP_IDS.length
                  ? "All 5 critical recovery steps completed"
                  : `Recovery progress: ${completedCount} of ${STEP_IDS.length} steps completed`}
              </span>
              <span className="font-mono tabular-nums text-amber-900">
                {Math.round((completedCount / STEP_IDS.length) * 100)}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="First-hour recovery checklist progress"
              aria-valuenow={completedCount}
              aria-valuemin={0}
              aria-valuemax={STEP_IDS.length}
              className="h-2 w-full rounded-full bg-amber-200/80 overflow-hidden"
            >
              <div
                className="h-full w-full origin-left bg-emerald-600 transition-transform duration-300 ease-out"
                style={{
                  transform: `scaleX(${completedCount / STEP_IDS.length})`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Accessibility Action Bar + Status Toggle */}
        <div className="p-5 sm:px-7 sm:py-5 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
            {canSpeak && (
              <button
                type="button"
                onClick={handleSpeakSteps}
                aria-pressed={isSpeaking}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] rounded-xl text-base font-bold transition-all active:scale-[0.99] whitespace-nowrap ${
                  isSpeaking
                    ? "bg-red-700 hover:bg-red-800 text-white"
                    : "bg-slate-900 hover:bg-slate-800 text-white"
                }`}
              >
                {isSpeaking ? (
                  <>
                    <VolumeX className="w-5 h-5 shrink-0" aria-hidden="true" />
                    Stop Reading
                  </>
                ) : (
                  <>
                    <Volume2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                    Speak Steps Aloud
                  </>
                )}
              </button>
            )}

            {trustedContact && trustedTel ? (
              <a
                href={`tel:${trustedTel}`}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] max-w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-base font-bold transition-all active:scale-[0.99] sm:whitespace-nowrap break-words"
              >
                <PhoneCall className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Call {trustedContact.name}</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setShowContactForm((prev) => !prev)}
                aria-expanded={showContactForm}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-base font-semibold transition-all active:scale-[0.99] whitespace-nowrap"
              >
                <UserCheck className="w-5 h-5 shrink-0 text-slate-700" aria-hidden="true" />
                Call Trusted Contact
              </button>
            )}

            <button
              type="button"
              onClick={() => handleCopySummary("notes")}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-base font-semibold transition-all active:scale-[0.99] whitespace-nowrap"
            >
              {copiedKey === "notes" ? (
                <>
                  <Check className="w-5 h-5 shrink-0 text-emerald-700" aria-hidden="true" />
                  Incident Notes Copied
                </>
              ) : (
                <>
                  <Copy className="w-5 h-5 shrink-0" aria-hidden="true" />
                  Copy Incident Notes
                </>
              )}
            </button>
          </div>

          {/* Saved Trusted Contact Quick Bar (when saved) */}
          {trustedContact && !showContactForm && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-base text-slate-800">
                <span className="font-semibold text-slate-900">
                  Trusted Contact: {trustedContact.name}
                </span>{" "}
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>{" "}
                <span className="font-mono tabular-nums text-slate-700">
                  {trustedContact.phone}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={whatsappContactHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  WhatsApp
                </a>
                <a
                  href={smsContactHref}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-sm font-semibold whitespace-nowrap"
                >
                  SMS
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setContactNameDraft(trustedContact.name);
                    setContactPhoneDraft(trustedContact.phone);
                    setShowContactForm(true);
                  }}
                  className="px-3 py-2 min-h-[40px] rounded-lg text-sm font-semibold text-slate-700 hover:text-slate-900 underline underline-offset-4 whitespace-nowrap"
                >
                  Edit
                </button>
              </div>
            </div>
          )}

          {/* Quick Save Trusted Contact Drawer */}
          {showContactForm && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="space-y-0.5">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Save a Trusted Family Contact on This Device
                </h2>
                <p className="text-base text-slate-700">
                  Saved only in your browser so you can call or message them in
                  one tap during a stressful moment.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="trusted-contact-name"
                    className="text-sm font-semibold text-slate-800"
                  >
                    Name (e.g., Son, Daughter, Spouse)
                  </label>
                  <input
                    id="trusted-contact-name"
                    type="text"
                    value={contactNameDraft}
                    onChange={(e) => setContactNameDraft(e.target.value)}
                    placeholder="e.g., Priya (Daughter)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 min-h-[46px] text-base text-slate-900"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="trusted-contact-phone"
                    className="text-sm font-semibold text-slate-800"
                  >
                    Phone Number
                  </label>
                  <input
                    id="trusted-contact-phone"
                    type="tel"
                    value={contactPhoneDraft}
                    onChange={(e) => {
                      setContactPhoneDraft(e.target.value);
                      if (contactError) setContactError(null);
                    }}
                    placeholder="e.g., +91 98765 43210"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 min-h-[46px] text-base font-mono text-slate-900"
                  />
                </div>
              </div>

              {contactError && (
                <p role="alert" className="text-sm font-semibold text-red-700">
                  {contactError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveTrustedContact}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-base font-semibold whitespace-nowrap"
                >
                  Save Contact
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowContactForm(false);
                    setContactError(null);
                  }}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-base font-semibold whitespace-nowrap"
                >
                  Cancel
                </button>
                {trustedContact && (
                  <button
                    type="button"
                    onClick={handleRemoveTrustedContact}
                    className="px-3 py-2.5 min-h-[44px] text-sm font-semibold text-red-700 hover:text-red-900 underline underline-offset-4 whitespace-nowrap"
                  >
                    Remove Saved Contact
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Status Toggle Segmented Filter */}
          <div className="pt-2 border-t border-slate-200 flex flex-col gap-2">
            <span
              id="recovery-status-label"
              className="text-base font-semibold text-slate-900"
            >
              What happened? Filter Step 2 guidance:
            </span>
            <div
              role="radiogroup"
              aria-labelledby="recovery-status-label"
              className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1.5 bg-slate-100 rounded-xl"
            >
              {(
                ["otp_shared", "money_transferred", "both"] as RecoveryStatus[]
              ).map((option) => {
                const active = status === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setStatus(option)}
                    className={`px-4 py-2.5 min-h-[48px] rounded-lg text-base font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-700 hover:text-slate-950 hover:bg-white/60"
                    }`}
                  >
                    {STATUS_LABELS[option]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5 Step-by-Step Tappable Recovery Checklist Cards */}
      <ol aria-label="First-Hour Recovery Steps" className="flex flex-col gap-4">
        {/* STEP 1 */}
        <li
          className={`rounded-2xl border transition-colors ${
            isStepDone("step-1")
              ? "bg-emerald-50/70 border-emerald-300"
              : "bg-white border-slate-200"
          }`}
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={isStepDone("step-1")}
            onClick={() => toggleStep("step-1")}
            className="w-full text-left px-5 py-4 sm:px-6 sm:py-5 flex items-start gap-4 hover:bg-slate-50/60 rounded-t-2xl transition-colors"
          >
            <span
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg font-mono text-base font-bold shrink-0 mt-0.5 border ${
                isStepDone("step-1")
                  ? "bg-emerald-700 border-emerald-700 text-white"
                  : "bg-white border-slate-400 text-slate-900"
              }`}
            >
              {isStepDone("step-1") ? (
                <Check className="w-5 h-5" aria-hidden="true" />
              ) : (
                "1"
              )}
            </span>
            <div className="space-y-1 min-w-0 flex-1">
              <div className="text-sm font-semibold text-amber-900">
                Do this first — takes under 1 minute
              </div>
              <h2
                className={`font-display text-xl sm:text-2xl font-bold leading-snug ${
                  isStepDone("step-1")
                    ? "line-through text-emerald-950/75"
                    : "text-slate-900"
                }`}
              >
                End contact and block the scammer
              </h2>
            </div>
          </button>

          <div className="px-5 pb-5 sm:px-6 sm:pb-6 sm:pl-[4.75rem] space-y-4">
            <p className="text-lg text-slate-800 leading-relaxed">
              Hang up the call, leave any screen-share or remote-control
              session, and do <strong className="font-bold">not</strong> pay any
              &ldquo;processing&rdquo; or &ldquo;refund&rdquo; fee to get money
              back. Scammers often push a second payment right after the first.
            </p>
            <div>
              <button
                type="button"
                onClick={onOpenSafeExcuse}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] w-full sm:w-auto max-w-full rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-base font-bold text-left transition-colors sm:whitespace-nowrap"
              >
                <PhoneIncoming
                  className="w-5 h-5 text-amber-800 shrink-0"
                  aria-hidden="true"
                />
                <span>Open Safe Hang-Up / Fake Call Screen</span>
              </button>
            </div>
          </div>
        </li>

        {/* STEP 2 */}
        <li
          className={`rounded-2xl border transition-colors ${
            isStepDone("step-2")
              ? "bg-emerald-50/70 border-emerald-300"
              : "bg-white border-slate-200"
          }`}
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={isStepDone("step-2")}
            onClick={() => toggleStep("step-2")}
            className="w-full text-left px-5 py-4 sm:px-6 sm:py-5 flex items-start gap-4 hover:bg-slate-50/60 rounded-t-2xl transition-colors"
          >
            <span
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg font-mono text-base font-bold shrink-0 mt-0.5 border ${
                isStepDone("step-2")
                  ? "bg-emerald-700 border-emerald-700 text-white"
                  : "bg-white border-slate-400 text-slate-900"
              }`}
            >
              {isStepDone("step-2") ? (
                <Check className="w-5 h-5" aria-hidden="true" />
              ) : (
                "2"
              )}
            </span>
            <div className="space-y-1 min-w-0 flex-1">
              <div className="text-sm font-semibold text-red-800">
                Critical — stops follow-up drains
              </div>
              <h2
                className={`font-display text-xl sm:text-2xl font-bold leading-snug ${
                  isStepDone("step-2")
                    ? "line-through text-emerald-950/75"
                    : "text-slate-900"
                }`}
              >
                Freeze your bank account, UPI, or card
              </h2>
            </div>
          </button>

          <div className="px-5 pb-5 sm:px-6 sm:pb-6 sm:pl-[4.75rem] space-y-3.5">
            <p className="text-lg text-slate-800 leading-relaxed">
              Open your banking or UPI app to block cards or UPI if you can
              safely do so, or call your bank&apos;s official 24x7 customer care
              / card-blocking helpline immediately.
            </p>

            {showOtpGuidance && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-1">
                <p className="font-display text-base font-bold text-amber-950">
                  If an OTP or PIN was shared:
                </p>
                <p className="text-lg text-amber-950 leading-relaxed">
                  Ask your bank to block digital and net banking access
                  immediately and reset your login password, UPI PIN, and MPIN.
                </p>
              </div>
            )}

            {showTransferGuidance && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-1">
                <p className="font-display text-base font-bold text-red-950">
                  If money was transferred:
                </p>
                <p className="text-lg text-red-950 leading-relaxed">
                  Request an immediate{" "}
                  <strong className="font-bold">
                    fraud freeze / lien mark
                  </strong>{" "}
                  on the outgoing transaction using your UTR or UPI Reference
                  ID.
                </p>
              </div>
            )}
          </div>
        </li>

        {/* STEP 3 */}
        <li
          className={`rounded-2xl border transition-colors ${
            isStepDone("step-3")
              ? "bg-emerald-50/70 border-emerald-300"
              : "bg-white border-slate-200"
          }`}
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={isStepDone("step-3")}
            onClick={() => toggleStep("step-3")}
            className="w-full text-left px-5 py-4 sm:px-6 sm:py-5 flex items-start gap-4 hover:bg-slate-50/60 rounded-t-2xl transition-colors"
          >
            <span
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg font-mono text-base font-bold shrink-0 mt-0.5 border ${
                isStepDone("step-3")
                  ? "bg-emerald-700 border-emerald-700 text-white"
                  : "bg-white border-slate-400 text-slate-900"
              }`}
            >
              {isStepDone("step-3") ? (
                <Check className="w-5 h-5" aria-hidden="true" />
              ) : (
                "3"
              )}
            </span>
            <div className="space-y-1 min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-700">
                Do not delete chats or SMS alerts yet
              </div>
              <h2
                className={`font-display text-xl sm:text-2xl font-bold leading-snug ${
                  isStepDone("step-3")
                    ? "line-through text-emerald-950/75"
                    : "text-slate-900"
                }`}
              >
                Save transaction and call proof
              </h2>
            </div>
          </button>

          <div className="px-5 pb-5 sm:px-6 sm:pb-6 sm:pl-[4.75rem] space-y-4">
            <p className="text-lg text-slate-800 leading-relaxed">
              Screenshot or note down the{" "}
              <strong className="font-bold">UTR / reference number</strong>,
              exact amount, date and time, beneficiary bank or UPI ID, phone
              numbers used, and any threat messages.
            </p>

            {/* Pre-populated details from prior /api/analyze run */}
            {analysis && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <p className="text-sm font-semibold text-slate-700">
                  Auto-captured from your CalmShield check:
                </p>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-base">
                  <div>
                    <dt className="text-xs font-semibold text-slate-600">
                      Scam Type
                    </dt>
                    <dd className="font-semibold text-slate-900">
                      {analysis.scamType}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-slate-600">
                      Impersonated Org
                    </dt>
                    <dd className="font-semibold text-slate-900">
                      {analysis.extractedEntities?.impersonatedOrg ||
                        "None identified"}
                    </dd>
                  </div>
                  {analysis.extractedEntities?.phoneNumbers?.length > 0 && (
                    <div>
                      <dt className="text-xs font-semibold text-slate-600">
                        Phone Numbers
                      </dt>
                      <dd className="font-mono text-slate-900 break-all">
                        {analysis.extractedEntities.phoneNumbers.join(", ")}
                      </dd>
                    </div>
                  )}
                  {analysis.extractedEntities?.upiIds?.length > 0 && (
                    <div>
                      <dt className="text-xs font-semibold text-slate-600">
                        UPI IDs
                      </dt>
                      <dd className="font-mono text-slate-900 break-all">
                        {analysis.extractedEntities.upiIds.join(", ")}
                      </dd>
                    </div>
                  )}
                  {analysis.extractedEntities?.urls?.length > 0 && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs font-semibold text-slate-600">
                        Suspicious Links
                      </dt>
                      <dd className="font-mono text-slate-900 break-all">
                        {analysis.extractedEntities.urls.join(", ")}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            )}

            {/* Quick Local Notes Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="recovery-bank-name"
                  className="text-sm font-semibold text-slate-800"
                >
                  Your Bank / UPI App
                </label>
                <input
                  id="recovery-bank-name"
                  type="text"
                  value={notes.bankName}
                  onChange={(e) => updateNote("bankName", e.target.value)}
                  placeholder="e.g., HDFC Bank, SBI, GPay"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 min-h-[48px] text-base text-slate-900"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="recovery-amount"
                  className="text-sm font-semibold text-slate-800"
                >
                  Amount Sent (if any)
                </label>
                <input
                  id="recovery-amount"
                  type="text"
                  value={notes.amountSent}
                  onChange={(e) => updateNote("amountSent", e.target.value)}
                  placeholder="e.g., ₹25,000"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 min-h-[48px] text-base font-mono text-slate-900"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="recovery-utr"
                  className="text-sm font-semibold text-slate-800"
                >
                  UTR / UPI Reference ID
                </label>
                <input
                  id="recovery-utr"
                  type="text"
                  value={notes.utrReference}
                  onChange={(e) => updateNote("utrReference", e.target.value)}
                  placeholder="12-digit UTR or Ref No."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 min-h-[48px] text-base font-mono text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="recovery-extra-notes"
                className="text-sm font-semibold text-slate-800"
              >
                Other details (caller number, beneficiary UPI/account, time)
              </label>
              <input
                id="recovery-extra-notes"
                type="text"
                value={notes.extraNotes}
                onChange={(e) => updateNote("extraNotes", e.target.value)}
                placeholder="Saved privately on this device and included when you copy your report"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 min-h-[48px] text-base text-slate-900"
              />
            </div>
          </div>
        </li>

        {/* STEP 4 */}
        <li
          className={`rounded-2xl border transition-colors ${
            isStepDone("step-4")
              ? "bg-emerald-50/70 border-emerald-300"
              : "bg-white border-slate-200"
          }`}
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={isStepDone("step-4")}
            onClick={() => toggleStep("step-4")}
            className="w-full text-left px-5 py-4 sm:px-6 sm:py-5 flex items-start gap-4 hover:bg-slate-50/60 rounded-t-2xl transition-colors"
          >
            <span
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg font-mono text-base font-bold shrink-0 mt-0.5 border ${
                isStepDone("step-4")
                  ? "bg-emerald-700 border-emerald-700 text-white"
                  : "bg-white border-slate-400 text-slate-900"
              }`}
            >
              {isStepDone("step-4") ? (
                <Check className="w-5 h-5" aria-hidden="true" />
              ) : (
                "4"
              )}
            </span>
            <div className="space-y-1 min-w-0 flex-1">
              <div className="text-sm font-semibold text-red-800">
                File within the first hour (&ldquo;Golden Hour&rdquo;)
              </div>
              <h2
                className={`font-display text-xl sm:text-2xl font-bold leading-snug ${
                  isStepDone("step-4")
                    ? "line-through text-emerald-950/75"
                    : "text-slate-900"
                }`}
              >
                Call 1930 and file on the Cybercrime Portal
              </h2>
            </div>
          </button>

          <div className="px-5 pb-5 sm:px-6 sm:pb-6 sm:pl-[4.75rem] space-y-4">
            <p className="text-lg text-slate-800 leading-relaxed">
              Call the National Cyber Crime Helpline on{" "}
              <strong className="font-mono font-bold">1930</strong> and submit a
              formal complaint on{" "}
              <strong className="font-bold">cybercrime.gov.in</strong> with your
              transaction IDs, bank name, and brief timeline. Keep the
              acknowledgement or complaint ID handy.
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href="tel:1930"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-red-700 hover:bg-red-800 text-white text-base font-bold transition-colors whitespace-nowrap"
              >
                <PhoneCall className="w-5 h-5 shrink-0" aria-hidden="true" />
                Call 1930 Now
              </a>

              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] max-w-full rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-base font-semibold transition-colors sm:whitespace-nowrap"
              >
                <span>Open cybercrime.gov.in</span>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={() => handleCopySummary("report1930")}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] max-w-full rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-base font-bold text-left transition-colors sm:whitespace-nowrap"
              >
                {copiedKey === "report1930" ? (
                  <>
                    <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>Formatted 1930 Report Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>Copy Formatted 1930 Report</span>
                  </>
                )}
              </button>
            </div>

            <div className="max-w-md flex flex-col gap-1">
              <label
                htmlFor="recovery-ack-id"
                className="text-sm font-semibold text-slate-800"
              >
                Save your 1930 / Portal Acknowledgement ID (optional)
              </label>
              <input
                id="recovery-ack-id"
                type="text"
                value={notes.acknowledgementId}
                onChange={(e) =>
                  updateNote("acknowledgementId", e.target.value)
                }
                placeholder="Paste complaint ID here once filed"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 min-h-[46px] text-base font-mono text-slate-900"
              />
            </div>
          </div>
        </li>

        {/* STEP 5 */}
        <li
          className={`rounded-2xl border transition-colors ${
            isStepDone("step-5")
              ? "bg-emerald-50/70 border-emerald-300"
              : "bg-white border-slate-200"
          }`}
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={isStepDone("step-5")}
            onClick={() => toggleStep("step-5")}
            className="w-full text-left px-5 py-4 sm:px-6 sm:py-5 flex items-start gap-4 hover:bg-slate-50/60 rounded-t-2xl transition-colors"
          >
            <span
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg font-mono text-base font-bold shrink-0 mt-0.5 border ${
                isStepDone("step-5")
                  ? "bg-emerald-700 border-emerald-700 text-white"
                  : "bg-white border-slate-400 text-slate-900"
              }`}
            >
              {isStepDone("step-5") ? (
                <Check className="w-5 h-5" aria-hidden="true" />
              ) : (
                "5"
              )}
            </span>
            <div className="space-y-1 min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-700">
                After immediate locks are in place
              </div>
              <h2
                className={`font-display text-xl sm:text-2xl font-bold leading-snug ${
                  isStepDone("step-5")
                    ? "line-through text-emerald-950/75"
                    : "text-slate-900"
                }`}
              >
                Follow up with your bank branch and a trusted relative
              </h2>
            </div>
          </button>

          <div className="px-5 pb-5 sm:px-6 sm:pb-6 sm:pl-[4.75rem] space-y-4">
            <p className="text-lg text-slate-800 leading-relaxed">
              Share your cybercrime acknowledgement number with your bank so
              your dispute stays linked to the official ticket, and let a
              trusted family member know what happened so they can help you
              track calls, SMS alerts, and follow-ups calmly.
            </p>

            {notes.acknowledgementId.trim() && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-800">
                Saved Acknowledgement ID:{" "}
                <strong className="font-mono font-bold text-slate-950 break-all">
                  {notes.acknowledgementId.trim()}
                </strong>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  copyToClipboard(calmFamilyUpdateText, "familyUpdate")
                }
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[48px] max-w-full rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-base font-semibold transition-colors sm:whitespace-nowrap"
              >
                {copiedKey === "familyUpdate" ? (
                  <>
                    <Check
                      className="w-4 h-4 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <span>Family Update Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Copy Calm Family Update</span>
                  </>
                )}
              </button>

              <a
                href={whatsappContactHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[48px] max-w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-base font-semibold transition-colors sm:whitespace-nowrap break-words"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {trustedContact
                    ? `WhatsApp ${trustedContact.name}`
                    : "Share on WhatsApp"}
                </span>
              </a>
            </div>
          </div>
        </li>
      </ol>
    </div>
  );
}
