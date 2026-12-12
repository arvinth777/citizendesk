import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
} from "recharts";
import {
  Sparkles,
  Loader2,
  AlertTriangle,
  MapPin,
  TrendingUp,
} from "lucide-react";
import { useCivicData } from "../context/CivicDataContext";
import { CommunityLeaderboard } from "../components/CommunityLeaderboard";
import { ReportStatusBadge } from "../components/ReportStatusBadge";
import { CATEGORY_LABELS } from "../data/showcaseData";

interface PredictiveForecast {
  forecast: string;
  riskLevel: "low" | "moderate" | "elevated" | "critical";
  hotspotZones: string[];
  recommendations: string[];
}

export function Dashboard() {
  const { reports } = useCivicData();
  const [forecast, setForecast] = useState<PredictiveForecast | null>(null);
  const [loadingForecast, setLoadingForecast] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);

  const stats = useMemo(() => {
    const total = reports.length;
    const resolved = reports.filter((r) => r.status === "resolved").length;
    const critical = reports.filter(
      (r) => r.severity >= 4 && r.status !== "resolved"
    ).length;
    const corroborations = reports.reduce(
      (sum, r) => sum + (r.corroborationCount || 0),
      0
    );
    const rate = total > 0 ? Math.round((resolved / total) * 100) : 0;
    return { total, resolved, critical, corroborations, rate };
  }, [reports]);

  const categoryData = useMemo(() => {
    const counts: Record<string, number> = {};
    reports.forEach((r) => {
      const label = CATEGORY_LABELS[r.category] || r.category;
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [reports]);

  const trendData = useMemo(() => {
    const days: { date: string; filed: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const label = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      const dayStart = new Date(d.setHours(0, 0, 0, 0)).getTime();
      const dayEnd = dayStart + 86400 * 1000;
      const filed = reports.filter((r) => {
        const ms = r.createdAt?.seconds
          ? r.createdAt.seconds * 1000
          : Date.now();
        return ms >= dayStart && ms < dayEnd;
      }).length;
      days.push({ date: label, filed });
    }
    return days;
  }, [reports]);

  const runForecast = async () => {
    setLoadingForecast(true);
    setForecastError(null);
    try {
      const res = await fetch("/api/predictive-insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reports }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error || "Could not compute Gemini forecast right now."
        );
      }
      setForecast(data);
    } catch (err: any) {
      setForecastError(
        err?.message || "Could not compute Gemini forecast right now."
      );
    } finally {
      setLoadingForecast(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b-2 border-[var(--color-ink)]">
        <div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] text-[var(--color-ink)]">
            Municipal analytics ledger
          </h1>
          <p className="text-sm text-[var(--color-muted)] mt-2">
            Live civic intake counts, ward clearance rates, and hotspot cluster tracking.
          </p>
        </div>

        <button
          type="button"
          onClick={runForecast}
          disabled={loadingForecast}
          className="wf-btn wf-btn-ink wf-btn-sm"
        >
          {loadingForecast ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Analyzing spatial clusters...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Run predictive forecast
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 border-2 border-[var(--color-ink)] bg-[var(--color-paper-3)]">
        {[
          {
            label: "Total filed cases",
            value: stats.total,
            tone: "text-[var(--color-ink)]",
          },
          {
            label: "Urgent open (Sev 4-5)",
            value: stats.critical,
            tone: "text-[var(--color-danger)]",
          },
          {
            label: "Clearance rate",
            value: `${stats.rate}%`,
            tone: "text-[var(--color-status-resolved)]",
          },
          {
            label: "Citizen confirmations",
            value: stats.corroborations,
            tone: "text-[var(--color-accent)]",
          },
        ].map((kpi, idx) => (
          <div
            key={kpi.label}
            className={`p-5 ${
              idx % 2 === 1 ? "border-l-2 border-[var(--color-ink)]" : ""
            } ${
              idx >= 2
                ? "border-t-2 lg:border-t-0 lg:border-l-2 border-[var(--color-ink)]"
                : ""
            }`}
          >
            <p className="text-xs font-medium text-[var(--color-muted)]">
              {kpi.label}
            </p>
            <p className={`text-3xl sm:text-4xl font-extrabold mt-2 tabular-nums ${kpi.tone}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {forecastError && (
        <div className="p-4 border-2 border-[var(--color-danger)] bg-[var(--color-danger-soft)] text-sm text-[var(--color-danger)]">
          {forecastError}
        </div>
      )}

      {forecast && (
        <div className="gallery-surface overflow-hidden">
          <div className="px-6 py-4 border-b-2 border-[var(--color-ink)] bg-[var(--color-paper-2)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--color-ink)]">
              <TrendingUp className="w-4 h-4 text-[var(--color-accent)]" />
              30-day civic risk forecast
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--color-danger)]">
              <AlertTriangle className="w-3.5 h-3.5" />
              Risk level: {forecast.riskLevel}
            </span>
          </div>

          <div className="p-6 space-y-5">
            <p className="text-base sm:text-lg font-medium text-[var(--color-ink)] leading-relaxed">
              {forecast.forecast}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="signage-well p-4">
                <p className="text-xs font-extrabold text-[var(--color-ink)] mb-2">
                  Hotspot corridors
                </p>
                <ul className="space-y-1.5 text-sm text-[var(--color-ink-2)]">
                  {(forecast.hotspotZones || []).map((z, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[var(--color-danger)] shrink-0" />
                      <span>{z}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="signage-well p-4">
                <p className="text-xs font-extrabold text-[var(--color-status-resolved)] mb-2">
                  Preventive recommendations
                </p>
                <ul className="space-y-1.5 text-xs text-[var(--color-ink-2)] list-disc pl-4">
                  {(forecast.recommendations || []).map((rec, i) => (
                    <li key={i} className="leading-relaxed">
                      {rec}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="gallery-surface p-6">
            <h2 className="text-lg font-extrabold text-[var(--color-ink)] mb-4">
              Reports by infrastructure category
            </h2>
            <div className="h-64 w-full text-[var(--color-muted)]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="currentColor"
                    opacity={0.22}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    stroke="currentColor"
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    stroke="currentColor"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--color-ink)",
                      border: "2px solid var(--color-ink)",
                      borderRadius: "0px",
                      fontSize: "12px",
                      color: "var(--color-paper)",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    fill="var(--color-accent)"
                    radius={[0, 0, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="gallery-surface p-6">
            <h2 className="text-lg font-extrabold text-[var(--color-ink)] mb-4">
              7-day civic intake trend
            </h2>
            <div className="h-56 w-full text-[var(--color-muted)]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={trendData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="currentColor"
                    opacity={0.22}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    stroke="currentColor"
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    stroke="currentColor"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--color-ink)",
                      border: "2px solid var(--color-ink)",
                      borderRadius: "0px",
                      fontSize: "12px",
                      color: "var(--color-paper)",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="filed"
                    stroke="var(--color-status-resolved)"
                    fill="var(--color-status-resolved)"
                    fillOpacity={0.2}
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <CommunityLeaderboard reports={reports} />

          <div className="gallery-surface overflow-hidden">
            <div className="px-6 py-4 border-b-2 border-[var(--color-ink)] bg-[var(--color-paper-2)]">
              <h2 className="text-lg font-extrabold text-[var(--color-ink)]">
                Top escalation priorities
              </h2>
            </div>
            <div className="px-6 py-2 divide-y divide-[var(--color-rule)]">
              {[...reports]
                .filter((r) => r.status !== "resolved")
                .sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0))
                .slice(0, 4)
                .map((r) => (
                  <div
                    key={r.id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[var(--color-ink)] truncate">
                        {r.address}
                      </p>
                      <p className="text-xs text-[var(--color-muted)] mt-0.5 tabular-nums">
                        {CATEGORY_LABELS[r.category]}, {r.corroborationCount}{" "}
                        confirmations
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <ReportStatusBadge status={r.status} size="xs" />
                      <span className="text-xs font-extrabold text-[var(--color-accent)] tabular-nums">
                        {r.priorityScore} pts
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
