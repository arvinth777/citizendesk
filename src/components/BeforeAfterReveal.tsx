import React, { useState, useRef } from "react";
import { MoveHorizontal } from "lucide-react";
import { CIVIC_IMAGES } from "../data/showcaseData";

export function BeforeAfterReveal() {
  const [position, setPosition] = useState(52);
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const updateFromClientX = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.max(6, Math.min(94, pct)));
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-8 items-start">
        <div className="space-y-5 min-w-0">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-ink)] leading-tight">
            Photographic proof on closure
          </h2>
          <p className="text-sm text-[var(--color-ink-2)] leading-relaxed">
            Drag the divider across this corridor restoration. After-repair photographs attach directly to the original ticket coordinates so fixes stay publicly auditable.
          </p>
          <div className="border-t-2 border-[var(--color-ink)] text-xs">
            <div className="flex justify-between gap-3 py-3 border-b border-[var(--color-rule)]">
              <span className="text-[var(--color-muted)]">Corridor</span>
              <span className="font-extrabold text-[var(--color-ink)] text-right">
                Kasturba Road, Ward 111
              </span>
            </div>
            <div className="flex justify-between gap-3 py-3 border-b border-[var(--color-rule)]">
              <span className="text-[var(--color-muted)]">Confirmations</span>
              <span className="font-extrabold text-[var(--color-ink)] tabular-nums">
                14 residents
              </span>
            </div>
            <div className="flex justify-between gap-3 py-3 border-b border-[var(--color-rule)]">
              <span className="text-[var(--color-muted)]">Turnaround</span>
              <span className="font-extrabold text-[var(--color-status-resolved)] tabular-nums">
                4 days
              </span>
            </div>
          </div>
        </div>

        <figure className="border-2 border-[var(--color-ink)] bg-[var(--color-paper-3)]">
          <div
            ref={containerRef}
            role="slider"
            tabIndex={0}
            aria-label="Before and after repair comparison slider"
            aria-valuemin={6}
            aria-valuemax={94}
            aria-valuenow={Math.round(position)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                e.preventDefault();
                setPosition((p) => Math.max(6, p - 4));
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                setPosition((p) => Math.min(94, p + 4));
              }
            }}
            onPointerDown={(e) => {
              setDragging(true);
              (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
              updateFromClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (dragging) updateFromClientX(e.clientX);
            }}
            onPointerUp={() => setDragging(false)}
            onPointerCancel={() => setDragging(false)}
            className="relative aspect-[16/10] w-full overflow-hidden select-none cursor-ew-resize touch-none bg-[var(--color-ink)]"
          >
            <img
              src={CIVIC_IMAGES.heroBoulevard}
              alt="Restored Bengaluru boulevard after municipal repair"
              referrerPolicy="no-referrer"
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover wf-photo"
            />

            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
            >
              <img
                src={CIVIC_IMAGES.pothole}
                alt="Road crater documented before repair"
                referrerPolicy="no-referrer"
                draggable={false}
                className="w-full h-full object-cover wf-photo"
              />
            </div>

            <div
              className="pointer-events-none absolute inset-y-0 w-[2px] bg-[var(--color-paper)]"
              style={{ left: `${position}%` }}
            >
              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-10 h-10 bg-[var(--color-ink)] text-[var(--color-accent-2)] border-2 border-[var(--color-paper)] flex items-center justify-center">
                <MoveHorizontal className="w-4 h-4" />
              </div>
            </div>
          </div>

          <figcaption className="px-4 py-2.5 border-t-2 border-[var(--color-ink)] flex items-center justify-between gap-2 text-xs font-medium text-[var(--color-muted)]">
            <span>Left: reported crater</span>
            <span>Right: verified restoration</span>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
