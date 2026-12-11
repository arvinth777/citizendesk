import React, { useState } from "react";
import {
  Building2,
  Mail,
  Phone,
  ExternalLink,
  UserCheck,
  Wrench,
  Check,
  Send,
  Share2,
} from "lucide-react";
import { MunicipalityInfo, MunicipalityContact } from "../types/civic";

interface WardDirectoryPanelProps {
  info: MunicipalityInfo;
  onOpenEmailModal: () => void;
  hasPhoto?: boolean;
}

const ROLE_LABELS: Record<string, string> = {
  councillor: "Ward Councillor / Representative",
  roads: "Road Repair & Infrastructure",
  water: "Water Supply & Drainage",
  electrical: "Streetlight & Electrical",
  sanitation: "Solid Waste & Sanitation",
  commissioner: "Zonal / Municipal Commissioner",
  general: "Civic Department",
};

function safeHref(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

const OfficerRow: React.FC<{ officer: MunicipalityContact }> = ({ officer }) => {
  const roleLabel =
    (officer.roleTag && ROLE_LABELS[officer.roleTag]) || officer.department;
  return (
    <div className="p-3.5 rounded-xl bg-stone-900/[0.025] dark:bg-white/[0.035] border editorial-rule space-y-1.5 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#d94126] font-semibold">
            {roleLabel}
          </p>
          <p className="font-serif text-sm font-medium text-[#111315] dark:text-[#f4f2ec] mt-0.5">
            {officer.name || officer.designation}
          </p>
          {officer.name && officer.designation && (
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              {officer.designation} · {officer.department}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 font-mono text-[11px]">
        {officer.phone && (
          <a
            href={`tel:${officer.phone.replace(/[^0-9+]/g, "")}`}
            className="inline-flex items-center gap-1 text-[#111315] dark:text-[#f4f2ec] hover:text-[#d94126]"
          >
            <Phone className="w-3 h-3 text-stone-400" />
            {officer.phone}
          </a>
        )}
        {officer.email && (
          <span className="inline-flex items-center gap-1 text-[#145e42] dark:text-emerald-400 break-all">
            <Mail className="w-3 h-3 shrink-0" />
            {officer.email}
          </span>
        )}
      </div>

      {officer.office && (
        <p className="text-[11px] text-stone-500 dark:text-stone-400">
          {officer.office}
        </p>
      )}
    </div>
  );
}

export function WardDirectoryPanel({
  info,
  onOpenEmailModal,
  hasPhoto,
}: WardDirectoryPanelProps) {
  const [copiedSocial, setCopiedSocial] = useState(false);
  const portalUrl = safeHref(info.municipality?.portalUrl);
  const grievanceUrl = safeHref(info.ward?.grievancePortalUrl);

  const handleCopySocial = () => {
    if (!info.socialPostDraft) return;
    navigator.clipboard
      ?.writeText(info.socialPostDraft)
      .then(() => {
        setCopiedSocial(true);
        setTimeout(() => setCopiedSocial(false), 2200);
      })
      .catch(() => {});
  };

  return (
    <div className="space-y-5 pt-4 border-t editorial-rule">
      {/* Municipality & Ward Header */}
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-xl bg-[#111315] text-white dark:bg-[#f4f2ec] dark:text-[#111315] shrink-0">
          <Building2 className="w-5 h-5" />
        </div>
        <div className="min-w-0 space-y-1">
          <h3 className="font-serif text-lg font-medium text-[#111315] dark:text-[#f4f2ec] leading-snug">
            {info.municipality?.name}
          </h3>
          <p className="text-xs font-mono text-stone-500 dark:text-stone-400">
            {[
              info.ward?.wardNumber,
              info.ward?.wardName,
              info.ward?.zoneName,
              info.municipality?.district,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1 font-mono text-[11px]">
            {portalUrl && (
              <a
                href={portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#d94126] hover:underline"
              >
                Official Portal <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {grievanceUrl && (
              <a
                href={grievanceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#145e42] dark:text-emerald-400 hover:underline"
              >
                Grievance Portal <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Primary Action: Real Gmail Dispatch to Full Ward Hierarchy */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenEmailModal}
          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#d94126] hover:bg-[#b8321b] text-white text-xs font-mono font-medium transition-colors cursor-pointer shadow-sm"
        >
          <Send className="w-3.5 h-3.5" />
          {hasPhoto
            ? "Email Complaint + Photo to Ward Officials"
            : "Email Complaint to Ward Officials"}
        </button>

        {info.socialPostDraft && (
          <button
            type="button"
            onClick={handleCopySocial}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-stone-900/15 dark:border-white/15 text-xs font-mono font-medium text-[#111315] dark:text-[#f4f2ec] hover:border-stone-900 dark:hover:border-white transition-colors cursor-pointer"
          >
            {copiedSocial ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#145e42]" />
                Social Post Copied
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                Copy Social Post
              </>
            )}
          </button>
        )}
      </div>

      {/* Section A: Elected Representatives / Ward Councillor */}
      {info.electedRepresentatives && info.electedRepresentatives.length > 0 && (
        <div className="space-y-2.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-stone-500 dark:text-stone-400 font-semibold flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-[#145e42] dark:text-emerald-400" />
            Ward Councillor &amp; Elected Representatives
          </p>
          <div className="grid grid-cols-1 gap-2.5">
            {info.electedRepresentatives.map((rep, i) => (
              <OfficerRow key={`rep-${i}`} officer={rep} />
            ))}
          </div>
        </div>
      )}

      {/* Section B: Complete Government Engineering & Administrative Chain */}
      {info.contacts && info.contacts.length > 0 && (
        <div className="space-y-2.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-stone-500 dark:text-stone-400 font-semibold flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-[#d94126]" />
            Department Engineers &amp; Municipal Officers (Roads · Water ·
            Lighting · Sanitation · Commissioner)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {info.contacts.map((officer, i) => (
              <OfficerRow key={`off-${i}`} officer={officer} />
            ))}
          </div>
        </div>
      )}

      {/* Grounded Sources */}
      {info.sources && info.sources.length > 0 && (
        <div className="pt-3 border-t editorial-rule space-y-1.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Verified Directory Sources
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {info.sources.map((src, idx) => {
              const safe = safeHref(src.uri);
              if (!safe) return null;
              return (
                <a
                  key={idx}
                  href={safe}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-mono text-stone-600 dark:text-stone-300 hover:text-[#d94126]"
                >
                  <span className="max-w-[200px] truncate">{src.title}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
