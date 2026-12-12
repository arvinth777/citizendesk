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
    <div className="signage-well p-3.5 space-y-1.5 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-[var(--color-accent)]">
            {roleLabel}
          </p>
          <p className="text-sm font-extrabold text-[var(--color-ink)] mt-0.5">
            {officer.name || officer.designation}
          </p>
          {officer.name && officer.designation && (
            <p className="text-xs text-[var(--color-muted)]">
              {officer.designation}, {officer.department}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs">
        {officer.phone && (
          <a
            href={`tel:${officer.phone.replace(/[^0-9+]/g, "")}`}
            className="inline-flex items-center gap-1 text-[var(--color-ink)] hover:text-[var(--color-accent)] font-medium"
          >
            <Phone className="w-3 h-3 text-[var(--color-muted)]" />
            {officer.phone}
          </a>
        )}
        {officer.email && (
          <span className="inline-flex items-center gap-1 text-[var(--color-status-resolved)] font-medium break-all">
            <Mail className="w-3 h-3 shrink-0" />
            {officer.email}
          </span>
        )}
      </div>

      {officer.office && (
        <p className="text-xs text-[var(--color-muted)]">
          {officer.office}
        </p>
      )}
    </div>
  );
};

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
    <div className="space-y-5 pt-4 border-t-2 border-[var(--color-ink)]">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 bg-[var(--color-ink)] text-[var(--color-paper)] flex items-center justify-center shrink-0">
          <Building2 className="w-5 h-5" />
        </div>
        <div className="min-w-0 space-y-1">
          <h3 className="text-base font-extrabold text-[var(--color-ink)] leading-snug">
            {info.municipality?.name}
          </h3>
          <p className="text-xs text-[var(--color-muted)]">
            {[
              info.ward?.wardNumber,
              info.ward?.wardName,
              info.ward?.zoneName,
              info.municipality?.district,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-extrabold">
            {portalUrl && (
              <a
                href={portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[var(--color-accent)] hover:underline"
              >
                Official portal <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {grievanceUrl && (
              <a
                href={grievanceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[var(--color-status-resolved)] hover:underline"
              >
                Grievance portal <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenEmailModal}
          className="wf-btn wf-btn-primary wf-btn-sm flex-1 sm:flex-none"
        >
          <Send className="w-3.5 h-3.5" />
          {hasPhoto
            ? "Email complaint with photo"
            : "Email complaint to officials"}
        </button>

        {info.socialPostDraft && (
          <button
            type="button"
            onClick={handleCopySocial}
            className="wf-btn wf-btn-sm"
          >
            {copiedSocial ? (
              <>
                <Check className="w-3.5 h-3.5 text-[var(--color-status-resolved)]" />
                Copied
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                Copy social post
              </>
            )}
          </button>
        )}
      </div>

      {info.electedRepresentatives && info.electedRepresentatives.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-xs font-extrabold text-[var(--color-ink)] flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-[var(--color-status-resolved)]" />
            Ward councillor and elected representatives
          </p>
          <div className="grid grid-cols-1 gap-2.5">
            {info.electedRepresentatives.map((rep, i) => (
              <OfficerRow key={`rep-${i}`} officer={rep} />
            ))}
          </div>
        </div>
      )}

      {info.contacts && info.contacts.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-xs font-extrabold text-[var(--color-ink)] flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-[var(--color-accent)]" />
            Department engineers and municipal officers
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {info.contacts.map((officer, i) => (
              <OfficerRow key={`off-${i}`} officer={officer} />
            ))}
          </div>
        </div>
      )}

      {info.sources && info.sources.length > 0 && (
        <div className="pt-3 border-t border-[var(--color-rule)] space-y-1.5">
          <p className="text-xs font-extrabold text-[var(--color-muted)]">
            Verified directory sources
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
                  className="inline-flex items-center gap-1 text-xs text-[var(--color-ink-2)] hover:text-[var(--color-accent)]"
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
