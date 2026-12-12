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
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="signage-float w-full max-w-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-6 py-4 border-b-2 border-[var(--color-ink)] bg-[var(--color-paper-2)] flex items-center justify-between gap-4">
              <div>
                <h2
                  id="gmail-confirm-title"
                  className="text-lg sm:text-xl font-extrabold text-[var(--color-ink)]"
                >
                  Review and send complaint to ward officials
                </h2>
                <p className="text-xs text-[var(--color-muted)] mt-0.5">
                  Confirm recipients and draft before dispatching via Gmail
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close email dispatch modal"
                className="w-9 h-9 border-2 border-[var(--color-ink)] flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1 bg-[var(--color-paper-3)]">
              {sentResult ? (
                <div className="py-6 text-center space-y-4">
                  <div className="w-14 h-14 border-2 border-[var(--color-status-resolved)] bg-[var(--color-status-resolved-soft)] text-[var(--color-status-resolved)] flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <h3 className="text-2xl font-extrabold text-[var(--color-ink)]">
                    Official complaint email sent
                  </h3>
                  <p className="text-sm text-[var(--color-ink-2)] max-w-md mx-auto leading-relaxed">
                    Delivered via your Gmail account to{" "}
                    <strong className="text-[var(--color-ink)]">
                      {sentResult.recipientCount} municipal recipient
                      {sentResult.recipientCount === 1 ? "" : "s"}
                    </strong>
                    {sentResult.attachedPhoto
                      ? " with your street photograph attached."
                      : "."}
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    Gmail reference ID: {sentResult.messageId}
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="wf-btn wf-btn-ink wf-btn-sm"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <>
                  {errorMsg && (
                    <div className="p-3.5 border-2 border-[var(--color-danger)] bg-[var(--color-danger-soft)] text-xs text-[var(--color-danger)] flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <label className="block text-xs font-extrabold text-[var(--color-ink)]">
                      Official ward and municipal recipients (
                      {selectedEmails.length} selected)
                    </label>

                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {discoveredRecipients.map((rec) => {
                        const checked = selectedEmails.includes(rec.email);
                        return (
                          <label
                            key={rec.email}
                            className="flex items-center gap-2.5 p-2.5 bg-[var(--color-paper)] border border-[var(--color-ink)] text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleEmail(rec.email)}
                              className="accent-[var(--color-accent)] w-4 h-4"
                            />
                            <div className="min-w-0 flex-1">
                              <span className="font-extrabold text-[var(--color-ink)] break-all">
                                {rec.email}
                              </span>
                              <span className="text-[var(--color-muted)] ml-2">
                                {rec.label}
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
                            className="flex items-center gap-2.5 p-2.5 bg-[var(--color-paper)] border border-[var(--color-ink)] text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked
                              onChange={() => toggleEmail(em)}
                              className="accent-[var(--color-accent)] w-4 h-4"
                            />
                            <span className="font-extrabold text-[var(--color-ink)] break-all">
                              {em}
                            </span>
                            <span className="text-[var(--color-muted)] ml-1">
                              Custom recipient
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
                        className="wf-input flex-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomEmail}
                        className="wf-btn wf-btn-sm"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="email-subject"
                      className="block text-xs font-extrabold text-[var(--color-ink)] mb-1"
                    >
                      Subject
                    </label>
                    <input
                      id="email-subject"
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="wf-input text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="email-body"
                      className="block text-xs font-extrabold text-[var(--color-ink)] mb-1"
                    >
                      Formal complaint message (GPS pin appended automatically)
                    </label>
                    <textarea
                      id="email-body"
                      rows={6}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      className="wf-input text-sm leading-relaxed"
                    />
                  </div>

                  {(mediaPreview || mediaUrl) && (
                    <div className="signage-well p-3 flex items-center gap-3.5">
                      <img
                        src={mediaPreview || mediaUrl || ""}
                        alt="Attached street evidence"
                        referrerPolicy="no-referrer"
                        className="w-16 h-12 object-cover border-2 border-[var(--color-ink)] shrink-0 wf-photo"
                      />
                      <div className="min-w-0 text-xs">
                        <p className="font-extrabold text-[var(--color-status-resolved)] flex items-center gap-1.5">
                          <Paperclip className="w-3.5 h-3.5 shrink-0" />
                          {mediaUrl
                            ? "Evidence photograph will be attached (civic-evidence.jpg)"
                            : "Submit report first or upload photo to attach file directly"}
                        </p>
                        <p className="text-[var(--color-muted)] mt-0.5 truncate tabular-nums">
                          GPS pin: {lat.toFixed(5)} N, {lng.toFixed(5)} E
                        </p>
                      </div>
                    </div>
                  )}

                  {!gmailToken && isFirebaseConfigured && (
                    <div className="p-4 border-2 border-[var(--color-ink)] bg-[var(--color-accent-2)] text-[var(--color-accent-2-ink)] flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs max-w-sm">
                        <p className="font-extrabold flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5" />
                          Connect Google account to send directly from Gmail
                        </p>
                        <p className="mt-0.5 opacity-90">
                          Your Gmail sending permission stays in memory for this
                          session only.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleConnectGmail}
                        disabled={connecting}
                        className="wf-btn wf-btn-sm bg-[var(--color-paper-3)] text-[var(--color-ink)]"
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

            {!sentResult && (
              <div className="px-6 py-4 border-t-2 border-[var(--color-ink)] bg-[var(--color-paper-2)] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleCopyLetter}
                  className="wf-btn wf-btn-sm"
                >
                  {copiedLetter ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--color-status-resolved)]" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy letter
                    </>
                  )}
                </button>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="wf-btn wf-btn-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmSend}
                    disabled={
                      sending || !gmailToken || selectedEmails.length === 0
                    }
                    className="wf-btn wf-btn-primary wf-btn-sm"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Sending via Gmail...
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        Confirm and send ({selectedEmails.length})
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
