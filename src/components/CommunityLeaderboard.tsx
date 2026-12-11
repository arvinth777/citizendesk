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
    <div className="gallery-surface rounded-2xl overflow-hidden">
      <div className="px-6 py-4 border-b editorial-rule flex items-center justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-stone-500 dark:text-stone-400">
            Neighborhood Stewards
          </p>
          <h3 className="font-serif text-xl font-medium text-[#111315] dark:text-[#f4f2ec]">
            Civic Impact Honor Roll
          </h3>
        </div>
        <Award className="w-5 h-5 text-[#d94126]" />
      </div>

      <ul className="p-5 divide-y divide-stone-900/10 dark:divide-white/10">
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
              className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono text-xs font-semibold text-stone-400 w-5 tabular-nums">
                  0{idx + 1}
                </span>
                <div className="w-9 h-9 rounded-full bg-[#111315] dark:bg-[#f4f2ec] text-white dark:text-[#111315] font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#111315] dark:text-[#f4f2ec] truncate">
                    {leader.name}
                  </div>
                  <div className="font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                    {leader.filed} filed · {leader.corroborations} confirmations
                  </div>
                </div>
              </div>
              <div className="font-mono text-sm font-semibold text-[#145e42] dark:text-emerald-400 tabular-nums shrink-0">
                {leader.score} pts
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
