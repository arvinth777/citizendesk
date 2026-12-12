import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";
import { CivicStatus } from "../types/civic";
import { STATUS_LABELS } from "../data/showcaseData";

interface ReportStatusBadgeProps {
  status: CivicStatus;
  size?: "xs" | "sm";
  variant?: "default" | "overlay";
  className?: string;
}

interface StatusStyleSpec {
  container: string;
  overlayContainer: string;
  dot: string;
  ring: string;
  ringSpeedClass: string;
  activeButton: string;
  isLivePulse: boolean;
}

export const STATUS_STYLE_MAP: Record<CivicStatus, StatusStyleSpec> = {
  open: {
    container:
      "bg-[var(--color-status-open-soft)] text-[var(--color-status-open)] border-[var(--color-status-open)]",
    overlayContainer:
      "bg-[var(--color-plate-bg)] text-[var(--color-accent-2)] border-[var(--color-accent-2)]",
    dot: "bg-[var(--color-status-open)]",
    ring: "bg-[var(--color-status-open)]",
    ringSpeedClass: "animate-status-ring",
    activeButton:
      "bg-[var(--color-status-open)] text-[var(--color-accent-ink)] border-[var(--color-status-open)]",
    isLivePulse: true,
  },
  verified: {
    container:
      "bg-[var(--color-status-verified-soft)] text-[var(--color-status-verified)] border-[var(--color-status-verified)]",
    overlayContainer:
      "bg-[var(--color-plate-bg)] text-[var(--color-accent-2)] border-[var(--color-accent-2)]",
    dot: "bg-[var(--color-status-verified)]",
    ring: "bg-[var(--color-status-verified)]",
    ringSpeedClass: "animate-status-ring",
    activeButton:
      "bg-[var(--color-accent-2)] text-[var(--color-accent-2-ink)] border-[var(--color-accent-2-ink)]",
    isLivePulse: true,
  },
  in_progress: {
    container:
      "bg-[var(--color-status-progress-soft)] text-[var(--color-status-progress)] border-[var(--color-status-progress)]",
    overlayContainer:
      "bg-[var(--color-accent)] text-[var(--color-accent-ink)] border-[var(--color-accent)]",
    dot: "bg-[var(--color-status-progress)]",
    ring: "bg-[var(--color-status-progress)]",
    ringSpeedClass: "animate-status-ring-fast",
    activeButton:
      "bg-[var(--color-accent)] text-[var(--color-accent-ink)] border-[var(--color-accent)]",
    isLivePulse: true,
  },
  resolved: {
    container:
      "bg-[var(--color-status-resolved-soft)] text-[var(--color-status-resolved)] border-[var(--color-status-resolved)]",
    overlayContainer:
      "bg-[var(--color-plate-bg)] text-[var(--color-plate-fg)] border-[var(--color-plate-fg)]",
    dot: "bg-[var(--color-status-resolved)]",
    ring: "bg-[var(--color-status-resolved)]",
    ringSpeedClass: "",
    activeButton:
      "bg-[var(--color-status-resolved)] text-[var(--color-accent-ink)] border-[var(--color-status-resolved)]",
    isLivePulse: false,
  },
};

export function ReportStatusBadge({
  status,
  size = "sm",
  variant = "default",
  className = "",
}: ReportStatusBadgeProps) {
  const prefersReduced = useReducedMotion();
  const spec = STATUS_STYLE_MAP[status] || STATUS_STYLE_MAP.open;
  const label = STATUS_LABELS[status] || status;

  const sizeClasses =
    size === "xs"
      ? "px-2 py-0.5 text-[11px] gap-1.5"
      : "px-2.5 py-1 text-xs gap-1.5";

  const surfaceClasses =
    variant === "overlay" ? spec.overlayContainer : spec.container;

  return (
    <motion.span
      key={status}
      initial={prefersReduced ? false : { scale: 0.94, opacity: 0.75 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={`inline-flex items-center border font-medium whitespace-nowrap shrink-0 transition-[background-color,border-color,color] duration-300 ${sizeClasses} ${surfaceClasses} ${className}`}
    >
      {status === "resolved" ? (
        <span
          className="relative flex h-3 w-3 items-center justify-center"
          aria-hidden="true"
        >
          <Check className="w-3 h-3 stroke-[2.75]" />
        </span>
      ) : (
        <span
          className="relative flex h-2 w-2 shrink-0 items-center justify-center"
          aria-hidden="true"
        >
          <span
            className={`absolute inset-0 rounded-full opacity-50 transition-colors duration-300 ${spec.ring} ${spec.ringSpeedClass}`}
          />
          <span
            className={`relative h-2 w-2 rounded-full transition-colors duration-300 animate-status-breathe ${spec.dot}`}
          />
        </span>
      )}
      <span>{label}</span>
    </motion.span>
  );
}
