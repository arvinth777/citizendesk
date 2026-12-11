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
      {/* Editorial Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b editorial-rule">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-stone-500 dark:text-stone-400 mb-2">
            Civic Telemetry &amp; Spatial Insights
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-medium tracking-tight text-[#111315] dark:text-[#f4f2ec]">
            Municipal Analytics Ledger
          </h1>
        </div>

        <button
          type="button"
          onClick={runForecast}
          disabled={loadingForecast}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111315] hover:bg-[#d94126] dark:bg-[#f4f2ec] dark:text-[#111315] dark:hover:bg-[#d94126] dark:hover:text-white text-white text-xs font-mono font-medium transition-colors disabled:opacity-60 cursor-pointer"
        >
          {loadingForecast ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Analyzing Spatial Clusters...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Run Gemini Predictive Forecast
            </>
          )}
        </button>
      </div>

      {/* Clean Unboxed Hairline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b editorial-rule pb-6 divide-y sm:divide-y-0 sm:divide-x divide-stone-900/10 dark:divide-white/10">
        {[
          {
            label: "Total Filed Cases",
            value: stats.total,
            tone: "text-[#111315] dark:text-[#f4f2ec]",
          },
          {
            label: "Urgent Open (Sev 4–5)",
            value: stats.critical,
            tone: "text-[#d94126]",
          },
          {
            label: "Clearance Rate",
            value: `${stats.rate}%`,
            tone: "text-[#145e42] dark:text-emerald-400",
          },
          {
            label: "Citizen Confirmations",
            value: stats.corroborations,
            tone: "text-[#111315] dark:text-[#f4f2ec]",
          },
        ].map((kpi, idx) => (
          <div
            key={kpi.label}
            className={`py-4 sm:py-2 ${idx === 0 ? "sm:pr-6" : "sm:px-6"}`}
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-stone-500 dark:text-stone-400">
              {kpi.label}
            </p>
            <p
              className={`font-serif text-4xl font-medium mt-2 tabular-nums ${kpi.tone}`}
            >
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {forecastError && (
        <div className="gallery-surface rounded-xl p-4 text-sm text-[#d94126]">
          {forecastError}
        </div>
      )}

      {forecast && (
        <div className="gallery-surface rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b editorial-rule flex items-center justify-between">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#145e42] dark:text-emerald-400">
              <TrendingUp className="w-4 h-4" />
              Gemini 30-Day Civic Risk Forecast
            </div>
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-[#d94126]">
              <AlertTriangle className="w-3.5 h-3.5" />
              Risk: {forecast.riskLevel}
            </span>
          </div>

          <div className="p-6 space-y-5">
            <p className="font-serif text-xl text-[#111315] dark:text-[#f4f2ec] leading-relaxed">
              {forecast.forecast}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-stone-900/[0.03] dark:bg-white/[0.04] border editorial-rule">
                <p className="font-mono text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400 font-semibold mb-2">
                  Hotspot Corridors
                </p>
                <ul className="space-y-1.5 text-sm text-[#111315] dark:text-[#f4f2ec]">
                  {(forecast.hotspotZones || []).map((z, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#d94126] shrink-0" />
                      <span>{z}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-stone-900/[0.03] dark:bg-white/[0.04] border editorial-rule">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#145e42] dark:text-emerald-400 font-semibold mb-2">
                  Preventive Recommendations
                </p>
                <ul className="space-y-1.5 text-xs text-stone-700 dark:text-stone-300 list-disc pl-4">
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

      {/* Charts + Honor Roll */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="gallery-surface rounded-2xl p-6">
            <h3 className="font-serif text-xl font-medium text-[#111315] dark:text-[#f4f2ec] mb-4">
              Reports by Infrastructure Category
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#a8a29e"
                    opacity={0.25}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "#78716c" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#78716c" }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111315",
                      borderColor: "#292524",
                      borderRadius: "10px",
                      fontSize: "12px",
                      color: "#f4f2ec",
                    }}
                  />
                  <Bar dataKey="count" fill="#d94126" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="gallery-surface rounded-2xl p-6">
            <h3 className="font-serif text-xl font-medium text-[#111315] dark:text-[#f4f2ec] mb-4">
              7-Day Civic Intake Trend
            </h3>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={trendData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#a8a29e"
                    opacity={0.25}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: "#78716c" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#78716c" }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111315",
                      borderColor: "#292524",
                      borderRadius: "10px",
                      fontSize: "12px",
                      color: "#f4f2ec",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="filed"
                    stroke="#145e42"
                    fill="#145e42"
                    fillOpacity={0.22}
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <CommunityLeaderboard reports={reports} />

          <div className="gallery-surface rounded-2xl p-6 space-y-3">
            <h3 className="font-serif text-xl font-medium text-[#111315] dark:text-[#f4f2ec]">
              Top Escalation Priorities
            </h3>
            <div className="divide-y divide-stone-900/10 dark:divide-white/10">
              {[...reports]
                .filter((r) => r.status !== "resolved")
                .sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0))
                .slice(0, 4)
                .map((r) => (
                  <div
                    key={r.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111315] dark:text-[#f4f2ec] truncate">
                        {r.address}
                      </p>
                      <p className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                        {CATEGORY_LABELS[r.category]} · {r.corroborationCount}{" "}
                        confirmations
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <ReportStatusBadge status={r.status} size="xs" />
                      <span className="font-mono text-xs font-semibold text-[#d94126] tabular-nums">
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
