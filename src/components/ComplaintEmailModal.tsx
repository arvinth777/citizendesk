import React, { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Send,
  Paperclip,
  CheckCircle2,
  Loader2,
  Plus,
  AlertCircle,
  Copy,
  Check,
  Mail,
} from "lucide-react";
import { MunicipalityInfo } from "../types/civic";
import {
  connectGmailAccess,
  getGmailAccessToken,
  clearGmailAccessToken,
  isFirebaseConfigured,
} from "../lib/firebase";

interface ComplaintEmailModalProps {
  open: boolean;
  onClose: () => void;
  municipalityInfo: MunicipalityInfo;
  address: string;
  lat: number;
  lng: number;
  category: string;
  severity: number;
  description: string;
  mediaUrl?: string | null;
  mediaPreview?: string | null;
}

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export function ComplaintEmailModal({
  open,
  onClose,
  municipalityInfo,
  address,
  lat,
  lng,
  category,
  severity,
  description,
  mediaUrl,
  mediaPreview,
}: ComplaintEmailModalProps) {
  const discoveredRecipients = useMemo(() => {
    const map = new Map<string, { email: string; label: string }>();
    const allOfficers = [
      ...(municipalityInfo.electedRepresentatives || []),
      ...(municipalityInfo.contacts || []),
    ];
    for (const off of allOfficers) {
      const em = (off.email || "").trim().toLowerCase();
      if (EMAIL_RE.test(em) && !map.has(em)) {
        map.set(em, {
          email: em,
          label: `${off.name || off.designation} (${off.department})`,
        });
      }
    }
    for (const em of municipalityInfo.escalationEmails || []) {
      const clean = em.trim().toLowerCase();
      if (EMAIL_RE.test(clean) && !map.has(clean)) {
        map.set(clean, { email: clean, label: "Municipal Official Contact" });
      }
    }
    return Array.from(map.values());
  }, [municipalityInfo]);

  const [selectedEmails, setSelectedEmails] = useState<string[]>(() =>
    discoveredRecipients.map((r) => r.email)
  );
  const [customEmail, setCustomEmail] = useState("");
  const [subject, setSubject] = useState(
    municipalityInfo.emailTemplate?.subject ||
      `Formal Civic Complaint [${category}] — ${address}`
  );
  const [body, setBody] = useState(
    municipalityInfo.emailTemplate?.body ||
      `Respected Sir/Madam,\n\nI am writing to report a civic infrastructure issue (${category}, severity ${severity}/5) located at ${address} (${lat.toFixed(
        5
      )}, ${lng.toFixed(
        5
      )}).\n\nDetails: ${description}\n\nPhotographic evidence is attached for your immediate inspection and action. Kindly share a grievance docket number and expected repair timeline.\n\nSincerely,\nConcerned Resident`
  );
  const [gmailToken, setGmailToken] = useState<string | null>(() =>
    getGmailAccessToken()
  );
  const [connecting, setConnecting] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentResult, setSentResult] = useState<{
    messageId: string;
    recipientCount: number;
    attachedPhoto: boolean;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLetter, setCopiedLetter] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelectedEmails(discoveredRecipients.map((r) => r.email));
    setSubject(
      municipalityInfo.emailTemplate?.subject ||
        `Formal Civic Complaint [${category}] — ${address}`
    );
    setBody(
      municipalityInfo.emailTemplate?.body ||
        `Respected Sir/Madam,\n\nI am writing to report a civic infrastructure issue (${category}, severity ${severity}/5) located at ${address} (${lat.toFixed(
          5
        )}, ${lng.toFixed(
          5
        )}).\n\nDetails: ${description}\n\nPhotographic evidence is attached for your immediate inspection and action. Kindly share a grievance docket number and expected repair timeline.\n\nSincerely,\nConcerned Resident`
    );
    setGmailToken(getGmailAccessToken());
    setSentResult(null);
    setErrorMsg(null);
    setCustomEmail("");
  }, [
    open,
    discoveredRecipients,
    municipalityInfo,
    address,
    lat,
    lng,
    category,
    severity,
    description,
  ]);

  const toggleEmail = (em: string) => {
    setSelectedEmails((prev) =>
      prev.includes(em) ? prev.filter((x) => x !== em) : [...prev, em]
    );
  };

  const handleAddCustomEmail = () => {
    const clean = customEmail.trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) {
      setErrorMsg("Enter a valid government or officer email address.");
      return;
    }
    setErrorMsg(null);
    if (!selectedEmails.includes(clean)) {
      setSelectedEmails((prev) => [...prev, clean]);
    }
    setCustomEmail("");
  };

  const handleConnectGmail = async () => {
    setConnecting(true);
    setErrorMsg(null);
    try {
      const { accessToken } = await connectGmailAccess();
      setGmailToken(accessToken);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          "Could not connect Gmail. Please complete the Google sign-in prompt."
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleConfirmSend = async () => {
    if (selectedEmails.length === 0) {
      setErrorMsg("Select or add at least one official recipient email.");
      return;
    }
    let token = gmailToken || getGmailAccessToken();
    if (!token) {
      setErrorMsg("Please connect your Gmail account first to send.");
      return;
    }

    setSending(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/send-civic-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          to: [selectedEmails[0]],
          cc: selectedEmails.slice(1),
          subject,
          body,
          mediaUrl: mediaUrl || undefined,
          reportMeta: { address, lat, lng, category, severity },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.needsReauth) {
          clearGmailAccessToken();
          setGmailToken(null);
        }
        throw new Error(data.error || "Gmail dispatch failed.");
      }
      setSentResult({
        messageId: data.messageId,
        recipientCount: data.recipientCount,
        attachedPhoto: data.attachedPhoto,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to send email via Gmail.");
    } finally {
      setSending(false);
    }
  };

  const handleCopyLetter = () => {
    navigator.clipboard
      ?.writeText(
        `To: ${selectedEmails.join(", ")}\nSubject: ${subject}\n\n${body}`
      )
      .then(() => {
        setCopiedLetter(true);
        setTimeout(() => setCopiedLetter(false), 2200);
      })
      .catch(() => {});
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gmail-confirm-title"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="gallery-surface rounded-2xl w-full max-w-2xl overflow-hidden max-h-[90vh] flex flex-col bg-[#f6f4ef] dark:bg-[#16191d]"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b editorial-rule flex items-center justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#d94126] font-semibold">
                  Confirm Official Gmail Dispatch
                </p>
                <h2
                  id="gmail-confirm-title"
                  className="font-serif text-xl sm:text-2xl font-medium text-[#111315] dark:text-[#f4f2ec]"
                >
                  Review &amp; Send Complaint to Ward Officials
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close email dispatch modal"
                className="p-2 rounded-full text-stone-500 hover:text-[#111315] dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {sentResult ? (
                <div className="py-6 text-center space-y-4">
                  <div className="w-14 h-14 rounded-full bg-[#145e42]/12 text-[#145e42] dark:text-emerald-400 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <h3 className="font-serif text-2xl font-medium text-[#111315] dark:text-[#f4f2ec]">
                    Official Complaint Email Sent
                  </h3>
                  <p className="text-sm text-stone-600 dark:text-stone-300 max-w-md mx-auto">
                    Delivered via your Gmail account to{" "}
                    <strong className="text-[#111315] dark:text-white">
                      {sentResult.recipientCount} municipal recipient
                      {sentResult.recipientCount === 1 ? "" : "s"}
                    </strong>
                    {sentResult.attachedPhoto
                      ? " with your street photograph attached."
                      : "."}
                  </p>
                  <p className="font-mono text-[11px] text-stone-500">
                    Gmail Reference ID: {sentResult.messageId}
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-6 py-2.5 rounded-full bg-[#111315] dark:bg-[#f4f2ec] text-white dark:text-[#111315] text-xs font-mono font-medium cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <>
                  {errorMsg && (
                    <div className="p-3.5 rounded-xl bg-[#d94126]/10 border border-[#d94126]/30 text-xs text-[#9c2814] dark:text-red-300 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {/* Recipients Selection */}
                  <div className="space-y-2.5">
                    <label className="block font-mono text-[11px] uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Official Ward &amp; Municipal Recipients (
                      {selectedEmails.length} selected)
                    </label>

                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {discoveredRecipients.map((rec) => {
                        const checked = selectedEmails.includes(rec.email);
                        return (
                          <label
                            key={rec.email}
                            className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white dark:bg-stone-900 border editorial-rule text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleEmail(rec.email)}
                              className="accent-[#145e42] w-4 h-4"
                            />
                            <div className="min-w-0 flex-1">
                              <span className="font-mono font-semibold text-[#111315] dark:text-[#f4f2ec]">
                                {rec.email}
                              </span>
                              <span className="text-stone-500 dark:text-stone-400 ml-2 truncate">
                                — {rec.label}
                              </span>
                            </div>
                          </label>
                        );
                      })}
                      {selectedEmails
                        .filter(
                          (em) =>
                            !discoveredRecipients.some((r) => r.email === em)
                        )
                        .map((em) => (
                          <label
                            key={em}
                            className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white dark:bg-stone-900 border editorial-rule text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked
                              onChange={() => toggleEmail(em)}
                              className="accent-[#145e42] w-4 h-4"
                            />
                            <span className="font-mono font-semibold text-[#111315] dark:text-[#f4f2ec]">
                              {em}
                            </span>
                            <span className="text-stone-500 ml-1">
                              — Custom recipient
                            </span>
                          </label>
                        ))}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={customEmail}
                        onChange={(e) => setCustomEmail(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCustomEmail();
                          }
                        }}
                        placeholder="Add another councillor or officer email..."
                        className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-900/12 dark:border-white/12 text-xs text-[#111315] dark:text-[#f4f2ec] focus:outline-none focus:border-[#d94126]"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomEmail}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-stone-900/15 dark:border-white/15 text-xs font-mono text-[#111315] dark:text-[#f4f2ec] hover:border-stone-900 dark:hover:border-white cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                  </div>

                  {/* Subject */}
                  <div>
                    <label
                      htmlFor="email-subject"
                      className="block font-mono text-[11px] uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1"
                    >
                      Subject
                    </label>
                    <input
                      id="email-subject"
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-900/12 dark:border-white/12 text-sm text-[#111315] dark:text-[#f4f2ec] focus:outline-none focus:border-[#d94126]"
                    />
                  </div>

                  {/* Body */}
                  <div>
                    <label
                      htmlFor="email-body"
                      className="block font-mono text-[11px] uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1"
                    >
                      Formal Complaint Message (GPS pin appended automatically)
                    </label>
                    <textarea
                      id="email-body"
                      rows={6}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      className="w-full p-3.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-900/12 dark:border-white/12 text-sm text-[#111315] dark:text-[#f4f2ec] leading-relaxed focus:outline-none focus:border-[#d94126]"
                    />
                  </div>

                  {/* Photo Attachment Preview */}
                  {(mediaPreview || mediaUrl) && (
                    <div className="p-3 rounded-xl bg-stone-900/[0.03] dark:bg-white/[0.04] border editorial-rule flex items-center gap-3.5">
                      <img
                        src={mediaPreview || mediaUrl || ""}
                        alt="Attached street evidence"
                        referrerPolicy="no-referrer"
                        className="w-16 h-12 rounded-lg object-cover border editorial-rule shrink-0"
                      />
                      <div className="min-w-0 text-xs">
                        <p className="font-mono font-semibold text-[#145e42] dark:text-emerald-400 flex items-center gap-1.5">
                          <Paperclip className="w-3.5 h-3.5" />
                          {mediaUrl
                            ? "Evidence photograph will be attached (civic-evidence.jpg)"
                            : "Submit report first or upload photo to attach file directly"}
                        </p>
                        <p className="text-stone-500 dark:text-stone-400 mt-0.5 truncate">
                          GPS Pin: {lat.toFixed(5)}°, {lng.toFixed(5)}°
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Gmail Auth Gate if needed */}
                  {!gmailToken && isFirebaseConfigured && (
                    <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/60 dark:border-amber-700/40 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-amber-950 dark:text-amber-200 max-w-sm">
                        <p className="font-semibold flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5" />
                          Connect your Google account to send directly from Gmail
                        </p>
                        <p className="mt-0.5 opacity-85">
                          Your Gmail sending permission stays in memory for this
                          session only.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleConnectGmail}
                        disabled={connecting}
                        className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white text-[#1f1f1f] border border-stone-300 hover:bg-stone-50 text-xs font-medium shadow-sm transition-colors cursor-pointer"
                      >
                        {connecting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 48 48"
                            className="w-4 h-4"
                          >
                            <path
                              fill="#EA4335"
                              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                            />
                            <path
                              fill="#4285F4"
                              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                            />
                            <path
                              fill="#34A853"
                              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                            />
                          </svg>
                        )}
                        Sign in with Google
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer Confirmation Controls */}
            {!sentResult && (
              <div className="px-6 py-4 border-t editorial-rule flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleCopyLetter}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-stone-900/15 dark:border-white/15 text-xs font-mono text-stone-700 dark:text-stone-200 hover:border-stone-900 dark:hover:border-white cursor-pointer"
                >
                  {copiedLetter ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#145e42]" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy Letter
                    </>
                  )}
                </button>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-full border border-stone-900/15 dark:border-white/15 text-xs font-mono font-medium text-stone-600 dark:text-stone-300 hover:text-[#111315] dark:hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmSend}
                    disabled={
                      sending || !gmailToken || selectedEmails.length === 0
                    }
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#145e42] hover:bg-[#197452] text-white text-xs font-mono font-medium disabled:opacity-45 transition-colors cursor-pointer"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Sending via Gmail...
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        Confirm &amp; Send Email ({selectedEmails.length})
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
