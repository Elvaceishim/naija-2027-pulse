import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  type InsightsResponse,
  LANGUAGE_LABELS,
  PAIN_POINT_META,
  SOURCE_LABELS,
  formatSentiment,
  getMoodVerdict,
} from "../api";
import { SPRING_CRITICALLY_DAMPED } from "../physics";

interface InsightsSectionProps {
  insights: InsightsResponse;
}

type TrendMode = "basket" | "yoy";

export function InsightsSection({ insights }: InsightsSectionProps) {
  const prefersReducedMotion = useReducedMotion();
  const [trendMode, setTrendMode] = useState<TrendMode>("basket");

  const basketSeries = useMemo(
    () =>
      insights.timeseries.map((pt) => ({
        ...pt,
        food_naira: pt.food_index !== null ? Math.round(pt.food_index * 100) : null,
        all_naira: pt.all_items_index !== null ? Math.round(pt.all_items_index * 100) : null,
      })),
    [insights.timeseries]
  );

  const yoySeries = useMemo(
    () => insights.timeseries.filter((pt) => pt.all_items_yoy_pct !== null),
    [insights.timeseries]
  );

  const firstPt = basketSeries[0];
  const lastPt = basketSeries[basketSeries.length - 1];

  const mainLanguages = useMemo(
    () => insights.languages.filter((l) => l.posts >= 5),
    [insights.languages]
  );

  return (
    <section
      id="trends"
      aria-labelledby="trends-heading"
      className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10 lg:py-20"
    >
      {/* 4-Year Basket vs Inflation Rate Story */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <h2 id="trends-heading" className="type-h2 m-0">
            Why 13.9% inflation still feels heavy
          </h2>
          <p className="type-lead mt-2 mb-0">
            Slower inflation does not mean prices went back down. A food basket that cost{" "}
            <strong className="font-semibold tabular-nums" style={{ color: "var(--text)" }}>
              ₦{firstPt?.food_naira?.toLocaleString("en-NG") ?? "6,286"}
            </strong>{" "}
            in January 2023 reached{" "}
            <strong className="font-semibold tabular-nums" style={{ color: "var(--danger)" }}>
              ₦{lastPt?.food_naira?.toLocaleString("en-NG") ?? "15,131"}
            </strong>{" "}
            in November 2026—more than double in four years.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Four-year chart view"
          className="ledger-well inline-flex self-start p-1"
        >
          {(
            [
              { id: "basket", label: "₦10,000 basket cost" },
              { id: "yoy", label: "Yearly inflation rate (%)" },
            ] as const
          ).map((tab) => {
            const active = trendMode === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTrendMode(tab.id)}
                className="pressable relative z-10 min-h-[44px] rounded-[var(--radius-sm)] px-4 text-[0.875rem] font-medium"
                style={{ color: active ? "var(--text)" : "var(--text-muted)" }}
              >
                {active && (
                  <motion.span
                    layoutId={prefersReducedMotion ? undefined : "trend-mode-pill"}
                    transition={
                      prefersReducedMotion ? { duration: 0.15 } : SPRING_CRITICALLY_DAMPED
                    }
                    className="absolute inset-0 -z-10 rounded-[var(--radius-sm)]"
                    style={{
                      backgroundColor: "var(--surface)",
                      boxShadow:
                        "0 1px 3px rgba(15, 27, 38, 0.08), 0 0 0 1px var(--line-subtle)",
                    }}
                  />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 4-Year Line Chart */}
      <div className="ledger-card mt-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="type-h3 m-0">
            {trendMode === "basket"
              ? "What a 2024 ₦10,000 basket cost each month (Jan 2023 – Nov 2026)"
              : "Official yearly inflation rate (Jan 2024 – Nov 2026)"}
          </h3>
          <div className="flex items-center gap-5 text-[0.8125rem]">
            <span className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: "var(--danger)" }}
              />
              Food
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: "var(--signal-blue)" }}
              />
              All household items
            </span>
          </div>
        </div>

        <div className="mt-5 h-[300px] w-full sm:h-[340px]">
          <ResponsiveContainer width="100%" height="100%">
            {trendMode === "basket" ? (
              <LineChart data={basketSeries} margin={{ top: 14, right: 20, bottom: 8, left: 10 }}>
                <CartesianGrid stroke="#DCE4EC" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  interval={5}
                  tick={{ fill: "#445668", fontSize: 12 }}
                  stroke="#CBD6E1"
                />
                <YAxis
                  domain={[5000, 17000]}
                  tick={{ fill: "#445668", fontSize: 12 }}
                  stroke="#CBD6E1"
                  tickFormatter={(v: number) => `₦${(v / 1000).toFixed(0)}k`}
                />
                <ReferenceLine
                  y={10000}
                  stroke="#0B6E4F"
                  strokeDasharray="4 4"
                  label={{
                    value: "2024 base (₦10,000)",
                    position: "insideTopLeft",
                    fill: "#0B6E4F",
                    fontSize: 11,
                  }}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    `₦${value.toLocaleString("en-NG")}`,
                    name === "food_naira" ? "Food basket" : "All items basket",
                  ]}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#CBD6E1",
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="food_naira"
                  stroke="#B91C3C"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="all_naira"
                  stroke="#1D4E89"
                  strokeWidth={2.2}
                  dot={false}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            ) : (
              <LineChart data={yoySeries} margin={{ top: 14, right: 20, bottom: 8, left: 10 }}>
                <CartesianGrid stroke="#DCE4EC" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  interval={4}
                  tick={{ fill: "#445668", fontSize: 12 }}
                  stroke="#CBD6E1"
                />
                <YAxis
                  domain={[0, 45]}
                  tick={{ fill: "#445668", fontSize: 12 }}
                  stroke="#CBD6E1"
                  tickFormatter={(v: number) => `${v}%`}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    `${value.toFixed(2)}%`,
                    name === "food_yoy_pct" ? "Food inflation (1 yr)" : "All items (1 yr)",
                  ]}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#CBD6E1",
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="food_yoy_pct"
                  stroke="#B91C3C"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="all_items_yoy_pct"
                  stroke="#1D4E89"
                  strokeWidth={2.2}
                  dot={false}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Platform Personality + Pidgin Sarcasm + Pain Severity */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Platform Personalities (7 cols) */}
        <div className="ledger-card p-5 sm:p-6 lg:col-span-7">
          <h3 className="type-h3 m-0">Where Nigerians talk—and how each platform differs</h3>
          <p className="type-caption mt-1 mb-0">
            Nairaland carries the sharpest economic frustration and sarcasm, while X shows
            the highest share of voters urging others to turn out.
          </p>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[460px] border-collapse text-left text-[0.9375rem] tabular-nums">
              <thead>
                <tr
                  className="border-b text-[0.8125rem]"
                  style={{ borderColor: "var(--line)", color: "var(--text-muted)" }}
                >
                  <th className="py-2 pr-3 font-medium">Platform</th>
                  <th className="py-2 pr-3 font-medium">Posts</th>
                  <th className="py-2 pr-3 font-medium">Mood</th>
                  <th className="py-2 pr-3 font-medium">Urging votes</th>
                  <th className="py-2 font-medium">Sarcasm</th>
                </tr>
              </thead>
              <tbody>
                {insights.platforms.map((p) => {
                  const mood = getMoodVerdict(p.avg_sentiment);
                  return (
                    <tr
                      key={p.source}
                      className="border-b"
                      style={{ borderColor: "var(--line-subtle)" }}
                    >
                      <td className="py-3 pr-3 font-semibold">
                        {SOURCE_LABELS[p.source] ?? p.source}
                      </td>
                      <td className="py-3 pr-3">{p.posts}</td>
                      <td className="py-3 pr-3">
                        <span style={{ color: "var(--danger)" }} className="font-medium">
                          {mood.label.replace("Feels ", "")}
                        </span>{" "}
                        <span className="text-[0.8125rem]" style={{ color: "var(--text-muted)" }}>
                          ({formatSentiment(p.avg_sentiment)})
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-medium" style={{ color: "var(--accent)" }}>
                        {p.mobilization_pct.toFixed(1)}%
                      </td>
                      <td className="py-3 font-medium">{p.sarcasm_pct.toFixed(1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pain Severity Strip */}
          <div className="mt-6">
            <div className="text-[0.875rem] font-semibold">
              Which issues trigger the strongest frustration?
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
              {insights.pain_severity.slice(0, 4).map((p) => {
                const label = PAIN_POINT_META[p.pain_point]?.label ?? p.pain_point;
                return (
                  <div
                    key={p.pain_point}
                    className="rounded-[var(--radius-md)] p-3"
                    style={{ backgroundColor: "var(--bg)" }}
                  >
                    <div className="text-[0.8125rem] font-medium">{label}</div>
                    <div
                      className="mt-1 text-[1.125rem] font-semibold"
                      style={{ color: "var(--danger)" }}
                    >
                      {formatSentiment(p.avg_sentiment)}
                    </div>
                    <div className="type-caption">{p.count} mentions</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Language & Pidgin Sarcasm (5 cols) */}
        <div className="ledger-card flex flex-col justify-between p-5 sm:p-6 lg:col-span-5">
          <div>
            <h3 className="type-h3 m-0">Why Nigerian Pidgin matters</h3>
            <p className="type-caption mt-1 mb-0">
              Sarcasm appears far more often in Nigerian Pidgin than in standard English—so
              basic English-only readers miss the real frustration.
            </p>

            <div className="mt-5 space-y-4 tabular-nums">
              {mainLanguages.map((l) => {
                const barWidth = Math.min(100, Math.max(6, l.sarcasm_pct * 4));
                const isPidgin = l.language === "pidgin";
                return (
                  <div key={l.language}>
                    <div className="flex items-baseline justify-between text-[0.9375rem]">
                      <span className="font-medium">
                        {LANGUAGE_LABELS[l.language] ?? l.language}{" "}
                        <span className="text-[0.8125rem]" style={{ color: "var(--text-muted)" }}>
                          ({l.posts} posts)
                        </span>
                      </span>
                      <span
                        className="font-semibold"
                        style={{ color: isPidgin ? "var(--danger)" : "var(--text)" }}
                      >
                        {l.sarcasm_pct.toFixed(1)}% sarcastic
                      </span>
                    </div>
                    <div
                      className="mt-2 h-2.5 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: "var(--surface-muted)" }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${barWidth}%`,
                          backgroundColor: isPidgin
                            ? "var(--danger)"
                            : "var(--signal-blue)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p
            className="type-caption mt-6 mb-0 rounded-[var(--radius-md)] p-3.5"
            style={{ backgroundColor: "var(--bg)" }}
          >
            Every post—whether in English, Pidgin, Hausa, Yoruba, Igbo, or mixed—is read in
            its original voice before scoring economic mood.
          </p>
        </div>
      </div>
    </section>
  );
}
