import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Camera, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { DOCUMENTARY_CHAPTERS } from "../data/showcaseData";

export function CivicStoryDeck() {
  const [activeIdx, setActiveIdx] = useState(0);
  const chapter = DOCUMENTARY_CHAPTERS[activeIdx];
  const total = DOCUMENTARY_CHAPTERS.length;

  const goNext = () => setActiveIdx((prev) => (prev + 1) % total);
  const goPrev = () => setActiveIdx((prev) => (prev - 1 + total) % total);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b-2 border-[var(--color-ink)] mb-8">
        <h2 className="text-2xl sm:text-4xl font-extrabold text-[var(--color-ink)]">
          Field investigations
        </h2>

        <div className="flex items-center border-2 border-[var(--color-ink)]">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous investigation"
            className="w-10 h-10 flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)] transition-colors duration-100 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="px-3 text-xs font-extrabold tabular-nums border-x-2 border-[var(--color-ink)]">
            0{activeIdx + 1} / 0{total}
          </span>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next investigation"
            className="w-10 h-10 flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)] transition-colors duration-100 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-8 items-start">
        {/* Framed Documentary Plate (No floating text on image) */}
        <figure className="border-2 border-[var(--color-ink)] bg-[var(--color-paper-3)]">
          <div className="aspect-[16/10] w-full overflow-hidden bg-[var(--color-ink)]">
            <img
              src={chapter.imageUrl}
              alt={chapter.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover wf-photo"
            />
          </div>
          <figcaption className="px-4 py-3 border-t-2 border-[var(--color-ink)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-[var(--color-ink)]">
              {chapter.caseCode} — {chapter.neighborhood}
            </span>
            <span className="text-[var(--color-muted)] tabular-nums">
              {chapter.coordinates}
            </span>
          </figcaption>
        </figure>

        {/* Chapter Record + Joined Choice Cells */}
        <div className="flex flex-col justify-between gap-6 min-w-0">
          <div className="space-y-4">
            <div className="signage-plate px-4 py-2.5 inline-block text-xs font-extrabold">
              <span className="signage-plate-figure">{chapter.outcome}</span>
            </div>

            <h3 className="text-xl sm:text-2xl font-extrabold text-[var(--color-ink)] leading-snug">
              {chapter.title}
            </h3>

            <p className="text-sm text-[var(--color-ink-2)] leading-relaxed">
              {chapter.caption}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                to={`/map?lat=${chapter.lat}&lng=${chapter.lng}`}
                className="wf-btn wf-btn-primary wf-btn-sm"
              >
                <MapPin className="w-3.5 h-3.5" />
                Locate on map
              </Link>
              <Link
                to={`/report?category=${chapter.category}`}
                className="wf-btn wf-btn-sm"
              >
                <Camera className="w-3.5 h-3.5" />
                Report similar
              </Link>
            </div>
          </div>

          <div className="border-t-2 border-[var(--color-ink)]">
            {DOCUMENTARY_CHAPTERS.map((ch, idx) => {
              const isActive = idx === activeIdx;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`w-full text-left py-3 px-3 border-b border-[var(--color-rule)] flex items-center justify-between gap-3 text-xs transition-colors duration-100 cursor-pointer ${
                    isActive
                      ? "bg-[var(--color-ink)] text-[var(--color-paper)] font-extrabold"
                      : "text-[var(--color-ink)] hover:bg-[var(--color-paper-2)] font-medium"
                  }`}
                >
                  <span className="truncate">
                    0{idx + 1}. {ch.title}
                  </span>
                  <span
                    className={`shrink-0 ${
                      isActive
                        ? "text-[var(--color-accent-2)]"
                        : "text-[var(--color-muted)]"
                    }`}
                  >
                    {ch.neighborhood.split(",")[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
