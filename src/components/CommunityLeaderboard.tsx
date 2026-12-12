import React, { useMemo } from "react";
import { Award } from "lucide-react";
import { CivicReport } from "../types/civic";

interface CommunityLeaderboardProps {
  reports: CivicReport[];
}

export function CommunityLeaderboard({ reports }: CommunityLeaderboardProps) {
  const leaders = useMemo(() => {
    const byName: Record<
      string,
      {
        name: string;
        filed: number;
        corroborations: number;
        resolved: number;
        score: number;
      }
    > = {};

    reports.forEach((r) => {
      const name = r.reporterName || "Citizen";
      if (!byName[name]) {
        byName[name] = {
          name,
          filed: 0,
          corroborations: 0,
          resolved: 0,
          score: 0,
        };
      }
      byName[name].filed += 1;
      byName[name].corroborations += r.corroborationCount || 0;
      if (r.status === "resolved") byName[name].resolved += 1;
      byName[name].score =
        byName[name].filed * 25 +
        byName[name].corroborations * 4 +
        byName[name].resolved * 40;
    });

    return Object.values(byName)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  }, [reports]);

  return (
    <div className="gallery-surface overflow-hidden">
      <div className="px-6 py-4 border-b-2 border-[var(--color-ink)] bg-[var(--color-paper-2)] flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-[var(--color-ink)]">
            Civic impact honor roll
          </h2>
          <p className="text-xs text-[var(--color-muted)] mt-0.5">
            Neighborhood stewards by verified reports
          </p>
        </div>
        <Award className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
      </div>

      <ul className="px-6 py-2 divide-y divide-[var(--color-rule)]">
        {leaders.map((leader, idx) => {
          const initials = leader.name
            .split(" ")
            .map((p) => p[0])
            .join("")
            .slice(0, 2)
            .toUpperCase();
          return (
            <li
              key={leader.name}
              className="py-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-xs font-extrabold text-[var(--color-muted)] w-5 tabular-nums">
                  0{idx + 1}
                </span>
                <div className="w-9 h-9 bg-[var(--color-ink)] text-[var(--color-paper)] text-xs font-extrabold flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-[var(--color-ink)] truncate">
                    {leader.name}
                  </div>
                  <div className="text-xs text-[var(--color-muted)] tabular-nums">
                    {leader.filed} filed, {leader.corroborations} confirmations
                  </div>
                </div>
              </div>
              <div className="text-sm font-extrabold text-[var(--color-status-resolved)] tabular-nums shrink-0">
                {leader.score} pts
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
